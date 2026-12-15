import { encrypt, decrypt, mask } from './vault'
import { evaluateIncident, type Check } from './checker'
import { AuthError, type Provider, type ProviderAdapter } from './providers/types'
import type { Store, Project } from './store'
import { gzipSync } from 'node:zlib'
import type { ObjectStorage } from './storage'
import { validateKey } from './keys'
import { verifyIngestToken, sanitize } from './ingest'
import { groupErrors, usageByDay, usageBy, loginSummary, uptimeStats } from './analysis'

export type AlertKind = 'down' | 'recovered' | 'expiring' | 'key' | 'storage'
export type AlertTarget = Pick<Project, 'name' | 'url'>
export type StorageBudget = { warnBytes: number; maxBytes: number }
/** Cloudflare R2 free tier is 10 GB-month: warn at 7 GB, never go past 9 GB. */
export const DEFAULT_BUDGET: StorageBudget = { warnBytes: 7e9, maxBytes: 9e9 }
const MIN_BACKUPS = 3
export type HubDeps = {
  store: Store
  getAdapter: (p: Provider) => ProviderAdapter
  sendAlert: (kind: AlertKind, project: AlertTarget, detail: string) => Promise<void>
  check: (url: string) => Promise<{ status: Check['status']; latencyMs: number; httpCode?: number }>
  now?: () => Date
  storage?: ObjectStorage
  storageBudget?: StorageBudget
}

const REAUTH_WINDOW_MS = 5 * 60_000
const EXPIRY_WARN_MS = 14 * 86_400_000

export class Hub {
  constructor(private d: HubDeps) {}
  private now = () => (this.d.now ?? (() => new Date()))()

  // ---- accounts ----
  async addAccount(i: { provider: Provider; label: string; token: string; canWrite?: boolean }) {
    const v = await this.d.getAdapter(i.provider).verify(i.token)
    if (!v.ok) throw new Error('Token failed verify: the provider rejected it')
    const a = await this.d.store.addAccount({ provider: i.provider, label: i.label, encryptedToken: encrypt(i.token), status: 'ok', canWrite: !!i.canWrite })
    return { id: a.id, provider: a.provider, label: a.label, status: a.status, tokenMask: mask(i.token) }
  }

  async importFromAccount(accountId: string) {
    const acc = await this.d.store.getAccount(accountId); if (!acc) throw new Error('Unknown account')
    let resources
    try { resources = await this.d.getAdapter(acc.provider).listResources(decrypt(acc.encryptedToken)) }
    catch (e) { if (e instanceof AuthError) await this.d.store.updateAccount(acc.id, { status: 'needs_attention' }); throw e }
    await this.d.store.updateAccount(acc.id, { status: 'ok' })
    let added = 0
    for (const r of resources) {
      const key = `${acc.id}:${r.externalId}`
      if (await this.d.store.findProjectByKey(key)) continue
      await this.d.store.addProject({ name: r.name, url: r.url ?? '', externalKey: key, hostRef: r.externalId, autorecover: false, ...(r.kind === 'repo' ? { repoAccountId: acc.id } : { hostAccountId: acc.id }) })
      added++
    }
    return { added, total: resources.length }
  }

  /** Re-import every linked account so new projects appear on their own. Sequential to respect provider rate limits; one broken account never stops the rest. */
  async syncAll() {
    const accounts = await this.d.store.listAccounts(); let added = 0, failed = 0
    for (const a of accounts) {
      try {
        const r = await this.importFromAccount(a.id); added += r.added
        if (r.added) await this.d.store.log({ kind: 'sync:added', detail: `${a.label}: ${r.added} new project${r.added > 1 ? 's' : ''}` })
      } catch (e) { failed++; await this.d.store.log({ kind: 'sync:failed', detail: `${a.label}: ${(e as Error).message}`.slice(0, 200) }) }
    }
    return { accounts: accounts.length, added, failed }
  }

  // ---- monitoring ----
  async runChecks() {
    const projects = (await this.d.store.listProjects()).filter(p => p.url)
    await Promise.all(projects.map(p => this.checkOne(p)))
  }

  private async checkOne(p: Project) {
    const r = await this.d.check(p.url)
    await this.d.store.addCheck({ projectId: p.id, status: r.status, latencyMs: r.latencyMs, httpCode: r.httpCode, at: this.now().toISOString() })
    const recent = await this.d.store.recentChecks(p.id, 3)
    const open = await this.d.store.openIncidentFor(p.id)
    const verdict = evaluateIncident(recent, !!open)
    if (verdict === 'open') {
      const inc = await this.d.store.openIncident(p.id)
      if (!inc) return // another run already opened it
      await this.d.sendAlert('down', p, `${p.name} failed 3 checks in a row`)
      await this.d.store.log({ projectId: p.id, kind: 'down', detail: 'Incident opened' })
      await this.attemptRecovery(p, inc.id)
    } else if (verdict === 'resolve' && open) {
      await this.d.store.resolveIncident(open.id)
      await this.d.sendAlert('recovered', p, `${p.name} is back up`)
      await this.d.store.log({ projectId: p.id, kind: 'recovered', detail: 'Incident resolved' })
    }
  }

  private async attemptRecovery(p: Project, incidentId: string) {
    const log = (kind: string, detail: string) => this.d.store.log({ projectId: p.id, kind: `recovery:${kind}`, detail })
    if (!p.autorecover) return
    const acc = p.hostAccountId ? await this.d.store.getAccount(p.hostAccountId) : undefined
    const ad = acc && this.d.getAdapter(acc.provider)
    if (!acc || !ad?.redeploy || !acc.canWrite || !p.hostRef) return void (await log('skipped', 'Host cannot be redeployed automatically — manual action needed'))
    try { await ad.redeploy(decrypt(acc.encryptedToken), p.hostRef); await this.d.store.updateIncident(incidentId, { recoveryTried: true }); await log('redeployed', 'Triggered redeploy') }
    catch (e) { await log('failed', String((e as Error).message)) }
  }

  // ---- secrets ----
  async addSecret(i: { projectId: string; name: string; service: string; value: string; expiresAt?: string }) {
    const s = await this.d.store.addSecret({ projectId: i.projectId, name: i.name, service: i.service, encryptedValue: encrypt(i.value), expiresAt: i.expiresAt })
    return { id: s.id, name: s.name, service: s.service, mask: mask(i.value), expiresAt: s.expiresAt }
  }
  async listSecrets(projectId?: string) {
    return (await this.d.store.listSecrets(projectId)).map(s => ({ id: s.id, projectId: s.projectId, name: s.name, service: s.service, expiresAt: s.expiresAt, mask: mask(decrypt(s.encryptedValue)) }))
  }
  async revealSecret(id: string, lastAuthAt: Date) {
    if (this.now().getTime() - lastAuthAt.getTime() > REAUTH_WINDOW_MS) throw new Error('Please re-auth to reveal secrets')
    const s = await this.d.store.getSecret(id); if (!s) throw new Error('Unknown secret')
    return decrypt(s.encryptedValue)
  }
  async checkExpiries() {
    const now = this.now().getTime()
    for (const s of await this.d.store.listSecrets()) {
      if (!s.expiresAt || s.expiryAlerted) continue
      if (new Date(s.expiresAt).getTime() - now > EXPIRY_WARN_MS) continue
      const p = await this.d.store.getProject(s.projectId); if (!p) continue
      await this.d.sendAlert('expiring', p, `${s.name} (${s.service}) expires ${s.expiresAt.slice(0, 10)}`)
      await this.d.store.updateSecret(s.id, { expiryAlerted: true })
    }
  }

  /** Retention keeps the free 500 MB database from filling: checks 30 days, events + log 90 days; analysis snapshots are kept. */
  async runPrune() {
    const ago = (d: number) => new Date(this.now().getTime() - d * 86_400_000).toISOString()
    return this.d.store.prune({ checks: ago(30), events: ago(90), logs: ago(90) })
  }

  // ---- backups (any S3-compatible bucket) ----
  async runBackup() {
    const st = this.d.storage; if (!st) return { skipped: true as const }
    const now = this.now(); const budget = this.d.storageBudget ?? DEFAULT_BUDGET
    const target: AlertTarget = { name: 'Helm backups', url: '' }
    try {
      const tables = await this.d.store.exportAll() // secrets and tokens are exported still encrypted
      const body = new Uint8Array(gzipSync(Buffer.from(JSON.stringify({ version: 1, createdAt: now.toISOString(), tables }))))
      const key = `backups/${now.toISOString().slice(0, 10)}.json.gz`
      let existing = (await st.list('backups/')).filter(o => o.key.endsWith('.json.gz') && o.key !== key).sort((a, b) => a.key.localeCompare(b.key)) // today's key is overwritten, so it is not counted
      const used = () => existing.reduce((a, o) => a + o.size, 0)
      // Never exceed the free tier: drop the oldest backups (keeping a few) to make room, otherwise refuse to upload.
      while (used() + body.length > budget.maxBytes && existing.length > MIN_BACKUPS) { await st.delete(existing[0].key); existing = existing.slice(1) }
      if (used() + body.length > budget.maxBytes) {
        const msg = `Backup skipped: ${((used() + body.length) / 1e9).toFixed(2)} GB would pass the ${(budget.maxBytes / 1e9).toFixed(0)} GB storage cap. Free space or raise the cap.`
        await this.d.store.log({ kind: 'backup:failed', detail: msg }); await this.d.sendAlert('storage', target, msg)
        return { ok: false as const, error: msg }
      }
      await st.put(key, body, 'application/gzip')
      existing = [...existing, { key, size: body.length, modified: now.toISOString() }]
      for (const o of existing.slice(0, Math.max(0, existing.length - 14))) await st.delete(o.key) // keep the newest 14
      await this.d.store.log({ kind: 'backup:ok', detail: `${key} (${body.length} bytes)` })
      if (used() >= budget.warnBytes) await this.warnStorage(target, used(), budget)
      return { ok: true as const, key, bytes: body.length }
    } catch (e) {
      const error = (e as Error).message.slice(0, 200)
      await this.d.store.log({ kind: 'backup:failed', detail: error })
      return { ok: false as const, error }
    }
  }
  /** At most one storage warning per week. */
  private async warnStorage(target: AlertTarget, used: number, b: StorageBudget) {
    const since = new Date(this.now().getTime() - 7 * 86_400_000).toISOString()
    if ((await this.d.store.listLog()).some(l => l.kind === 'storage:warn' && l.at >= since)) return
    const detail = `Backup storage is at ${(used / 1e9).toFixed(2)} GB, past the ${(b.warnBytes / 1e9).toFixed(0)} GB warning level (hard cap ${(b.maxBytes / 1e9).toFixed(0)} GB; R2 free tier is 10 GB).`
    await this.d.store.log({ kind: 'storage:warn', detail }); await this.d.sendAlert('storage', target, detail)
  }
  async storageUsage() { const b = this.d.storageBudget ?? DEFAULT_BUDGET; const l = this.d.storage ? await this.d.storage.list('backups/') : []; return { usedBytes: l.reduce((a, o) => a + o.size, 0), ...b } }
  async listBackups() { return this.d.storage ? (await this.d.storage.list('backups/')).sort((a, b) => b.key.localeCompare(a.key)) : [] }

  // ---- insights ----
  async ingest(projectId: string, token: string, payload: unknown) {
    if (!verifyIngestToken(projectId, token)) throw new Error('Invalid ingest token')
    const { kind, data } = sanitize(payload)
    let secretId: string | undefined
    if (kind === 'usage' && data.keyName) secretId = (await this.d.store.listSecrets(projectId)).find(x => x.name === data.keyName)?.id
    await this.d.store.addEvent({ kind, projectId, secretId, at: this.now().toISOString(), data })
  }

  async recordHubLogin(i: { ok: boolean; ip?: string; ua?: string; email?: string; reason?: 'ok' | 'not_owner' | 'bad_credentials' | 'reauth'; detail?: string }) {
    await this.d.store.addEvent({ kind: 'hub_login', at: this.now().toISOString(), data: { ok: i.ok, ip: i.ip, ua: i.ua?.slice(0, 200), email: i.email, reason: i.reason, detail: i.detail } })
  }

  async checkKeys() {
    for (const s of await this.d.store.listSecrets()) {
      const r = await validateKey(s.service, decrypt(s.encryptedValue))
      if (r.status === 'unchecked') continue
      const prev = (await this.d.store.listEvents({ kind: 'keycheck', secretId: s.id, limit: 1 })).at(-1)?.data.status
      await this.d.store.addEvent({ kind: 'keycheck', projectId: s.projectId, secretId: s.id, at: this.now().toISOString(), data: { status: r.status, detail: r.detail } })
      if (r.status === 'invalid' && prev !== 'invalid') {
        const p = await this.d.store.getProject(s.projectId)
        if (p) await this.d.sendAlert('key', p, `${s.name} (${s.service}) key was rejected by the provider — revoked or expired?`)
      }
    }
  }

  async runAnalysis() {
    const now = this.now(); const iso = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString()
    const [usage, errors, logins] = await Promise.all([this.d.store.listEvents({ kind: 'usage', since: iso(30) }), this.d.store.listEvents({ kind: 'error', since: iso(7) }), this.d.store.listEvents({ since: iso(30) })])
    const projects: Record<string, unknown> = {}
    for (const p of await this.d.store.listProjects()) projects[p.id] = { name: p.name, uptime24h: uptimeStats((await this.d.store.recentChecks(p.id, 288))), openIncident: !!(await this.d.store.openIncidentFor(p.id)) }
    const snapshot = { projects, errorGroups: groupErrors(errors).slice(0, 10), usageByDay: usageByDay(usage), usageByModel: usageBy(usage, 'model').slice(0, 10), logins: loginSummary(logins, now) }
    await this.d.store.addEvent({ kind: 'analysis', at: now.toISOString(), data: snapshot })
    return snapshot
  }
}
