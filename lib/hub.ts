import { encrypt, decrypt, mask } from './vault'
import { evaluateIncident, type Check } from './checker'
import { AuthError, type Provider, type ProviderAdapter, type WatchEvent } from './providers/types'
import type { Store, Project } from './store'
import { gzipSync } from 'node:zlib'
import type { ObjectStorage } from './storage'
import { validateKey } from './keys'
import { verifyIngestToken, sanitize } from './ingest'
import { groupErrors, usageByDay, usageBy, loginSummary, uptimeStats, totalUsage, type Ev } from './analysis'
import type { AppLink, AppLinkKind } from './store'

export type AlertKind = 'down' | 'recovered' | 'expiring' | 'key' | 'storage' | 'deploy'
export type AlertTarget = Pick<Project, 'name' | 'url'>
export type StorageBudget = { warnBytes: number; maxBytes: number }
/** Cloudflare R2 free tier is 10 GB-month: warn at 7 GB, never go past 9 GB. */
export const DEFAULT_BUDGET: StorageBudget = { warnBytes: 7e9, maxBytes: 9e9 }
const MIN_BACKUPS = 3
export type HubDeps = {
  store: Store
  getAdapter: (p: Provider) => ProviderAdapter
  sendAlert: (kind: AlertKind, project: AlertTarget, detail: string) => Promise<void>
  check: (url: string, opts?: { deep?: boolean; headers?: Record<string, string> }) => Promise<{ status: Check['status']; latencyMs: number; httpCode?: number; detail?: string }>
  now?: () => Date
  storage?: ObjectStorage
  storageBudget?: StorageBudget
}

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
    const norm = (x: string) => x.split('/').pop()!.toLowerCase().replace(/[^a-z0-9]/g, '')
    const byName = new Map((await this.d.store.listApps()).map(a => [norm(a.name), a.id]))
    for (const r of resources) {
      const key = `${acc.id}:${r.externalId}`
      if (await this.d.store.findProjectByKey(key)) continue
      const created = await this.d.store.addProject({ name: r.name, url: r.url ?? '', externalKey: key, hostRef: r.externalId, autorecover: false, ...(r.kind === 'repo' ? { repoAccountId: acc.id } : { hostAccountId: acc.id }) })
      const appId = byName.get(norm(r.name)); if (appId) await this.d.store.setProjectApp(created.id, appId) // new imports only: an existing project is never moved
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

  /** Deep-check settings for a project. '' clears a value; leaving bypassSecret undefined keeps the stored one. */
  async setHealth(projectId: string, h: { healthUrl?: string; bypassSecret?: string }) {
    await this.d.store.setProjectHealth(projectId, { ...(h.healthUrl !== undefined ? { healthUrl: h.healthUrl.trim() || null } : {}), ...(h.bypassSecret !== undefined ? { bypassEncrypted: h.bypassSecret ? encrypt(h.bypassSecret) : null } : {}) })
  }

  /** Polls each linked account for deployments, workflow runs and project status (webhooks are not on free plans). Records each event once; alerts on new failures from the last 24 hours. */
  async runWatchers() {
    const now = this.now().getTime(); const since = new Date(now - 14 * 86_400_000).toISOString(); const st = this.d.store
    for (const a of await st.listAccounts()) {
      const ad = this.d.getAdapter(a.provider); if (!ad.watch) continue
      let events: WatchEvent[]
      try { events = await ad.watch(decrypt(a.encryptedToken)) }
      catch (e) { if (e instanceof AuthError || (e as Error).name === 'AuthError') await st.updateAccount(a.id, { status: 'needs_attention' }); continue }
      const known = new Set<string>(); for (const k of ['deploy', 'ci', 'status'] as const) for (const e of await st.listEvents({ kind: k, since })) known.add(`${k}:${e.data.key}`)
      const projects = (await st.listProjects()).filter(p => p.hostAccountId === a.id || p.repoAccountId === a.id)
      for (const ev of events) {
        const id = `${ev.kind}:${ev.key}`; if (known.has(id)) continue; known.add(id)
        const proj = projects.find(p => p.name === ev.project)
        await st.addEvent({ kind: ev.kind, projectId: proj?.id, at: ev.at, data: { key: ev.key, project: ev.project, state: ev.state, ok: ev.ok, detail: ev.detail, url: ev.url, account: a.label, provider: a.provider } })
        const quiet = ev.kind === 'status' && ['INACTIVE', 'COMING_UP', 'RESTORING', 'PAUSING', 'GOING_DOWN'].includes(ev.state) // paused or changing on purpose
        if (!ev.ok && !quiet && now - new Date(ev.at).getTime() < 86_400_000) await this.d.sendAlert('deploy', proj ?? { name: ev.project, url: '' }, `${ev.kind === 'ci' ? 'Workflow failed' : ev.kind === 'status' ? `Project ${ev.state.toLowerCase().replace(/_/g, ' ')}` : 'Deployment failed'}: ${ev.detail}`)
      }
    }
  }

  // ---- monitoring ----
  async runChecks() {
    // A repo's homepage often equals its deployment's address: check each distinct URL once, on the deployment (host) if there is one.
    const best = new Map<string, Project>(); const key = (u: string) => u.trim().toLowerCase().replace(/\/+$/, '')
    for (const p of (await this.d.store.listProjects()).filter(p => p.url)) { const k = key(p.healthUrl || p.url), cur = best.get(k); if (!cur || (!cur.hostAccountId && p.hostAccountId)) best.set(k, p) }
    await Promise.all([...best.values()].map(p => this.checkOne(p)))
  }

  private async checkOne(p: Project) {
    // With a health URL the check is "deep": the app's own /api/health says whether its database and AI providers work. A bypass secret lets Helm through Vercel's login wall.
    const headers = p.bypassEncrypted ? { 'x-vercel-protection-bypass': decrypt(p.bypassEncrypted) } : undefined
    const r = await this.d.check(p.healthUrl || p.url, { deep: !!p.healthUrl, headers })
    await this.d.store.addCheck({ projectId: p.id, status: r.status, latencyMs: r.latencyMs, httpCode: r.httpCode, detail: r.detail, at: this.now().toISOString() })
    const recent = await this.d.store.recentChecks(p.id, 3)
    const open = await this.d.store.openIncidentFor(p.id)
    const verdict = evaluateIncident(recent, !!open)
    if (verdict === 'open') {
      const inc = await this.d.store.openIncident(p.id)
      if (!inc) return // another run already opened it
      const why = recent.at(-1) as { detail?: string } | undefined
      await this.d.sendAlert('down', p, `${p.name} failed 3 checks in a row${why?.detail ? ` (${why.detail})` : ''}`)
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
  async addSecret(i: { projectId?: string; name: string; service: string; value: string; expiresAt?: string }) {
    const s = await this.d.store.addSecret({ projectId: i.projectId, name: i.name, service: i.service, encryptedValue: encrypt(i.value), expiresAt: i.expiresAt })
    return { id: s.id, name: s.name, service: s.service, mask: mask(i.value), expiresAt: s.expiresAt }
  }
  async listSecrets(projectId?: string) {
    return (await this.d.store.listSecrets(projectId)).map(s => ({ id: s.id, projectId: s.projectId, name: s.name, service: s.service, expiresAt: s.expiresAt, mask: mask(decrypt(s.encryptedValue)) }))
  }
  async checkExpiries() {
    const now = this.now().getTime()
    for (const s of await this.d.store.listSecrets()) {
      if (!s.expiresAt || s.expiryAlerted) continue
      if (new Date(s.expiresAt).getTime() - now > EXPIRY_WARN_MS) continue
      const p = (s.projectId ? await this.d.store.getProject(s.projectId) : undefined) ?? { name: s.name, url: '' } // a shared key has no project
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

  /** A report from an app, identified by its app name (every app shares one reporting key). Only the whitelisted fields are kept. */
  async ingestForApp(appName: string, payload: unknown) {
    const want = appName.trim().toLowerCase(); const app = (await this.d.store.listApps()).find(a => a.name.trim().toLowerCase() === want)
    if (!app) throw new Error('Unknown app')
    const { kind, data } = sanitize(payload)
    let secretId: string | undefined
    if (kind === 'usage' && data.keyName) { const linked = new Set((await this.d.store.listSecretApps()).filter(x => x.appId === app.id).map(x => x.secretId)); secretId = (await this.d.store.listSecrets()).find(sec => sec.name === data.keyName && linked.has(sec.id))?.id }
    await this.d.store.addEvent({ kind, secretId, at: this.now().toISOString(), data: { ...data, app: app.name } })
  }

  async checkKeys() {
    for (const s of await this.d.store.listSecrets()) {
      const r = await validateKey(s.service, decrypt(s.encryptedValue))
      if (r.status === 'unchecked') continue
      const prev = (await this.d.store.listEvents({ kind: 'keycheck', secretId: s.id, limit: 1 })).at(-1)?.data.status
      await this.d.store.addEvent({ kind: 'keycheck', projectId: s.projectId, secretId: s.id, at: this.now().toISOString(), data: { status: r.status, detail: r.detail, models: r.models ?? [] } })
      if (r.status === 'invalid' && prev !== 'invalid') {
        const p = (s.projectId ? await this.d.store.getProject(s.projectId) : undefined) ?? { name: s.name, url: '' }
        await this.d.sendAlert('key', p, `${s.name} (${s.service}) key was rejected by the provider — revoked or expired?`)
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

  // ---- apps: one place for a project's repo, deployments, backend and AI services ----
  async createApp(name: string, notes?: string) {
    const clean = name.trim(); const existing = (await this.d.store.listApps()).find(a => a.name.trim().toLowerCase() === clean.toLowerCase())
    return existing ?? this.d.store.addApp({ name: clean, notes })
  }
  async addLink(appId: string, l: { kind: AppLinkKind; label: string; url?: string; ref?: string; provider?: string }): Promise<AppLink> { return this.d.store.upsertLink({ appId, ...l }) }
  async attachProject(projectId: string, appId: string) { await this.d.store.setProjectApp(projectId, appId) }
  async linkKey(secretId: string, appId: string) { await this.d.store.linkSecret(secretId, appId) }

  /** Everything the Apps and LLMs screens show. Never decrypts a secret: keys appear only as dots. */
  async overview() {
    const st = this.d.store; const since = new Date(this.now().getTime() - 30 * 86_400_000).toISOString()
    const [apps, links, projects, secrets, secretApps, usageEvents, keyChecks, accounts] = await Promise.all([st.listApps(), st.listLinks(), st.listProjects(), st.listSecrets(), st.listSecretApps(), st.listEvents({ kind: 'usage', since }), st.listEvents({ kind: 'keycheck' }), st.listAccounts()])
    const status = async (pid: string): Promise<'up' | 'slow' | 'down' | 'none'> => ((await st.openIncidentFor(pid)) ? 'down' : (await st.recentChecks(pid, 1)).at(-1)?.status ?? 'none')
    type PV = { id: string; name: string; url: string; status: 'up' | 'slow' | 'down' | 'none'; kind: 'repo' | 'deployment' | 'backend' | 'manual'; provider?: string }
    const pv = new Map<string, PV>(); const provOf = (id?: string) => accounts.find(a => a.id === id)?.provider
    for (const p of projects) {
      const provider = provOf(p.repoAccountId ?? p.hostAccountId)
      pv.set(p.id, { id: p.id, name: p.name, url: p.url, status: await status(p.id), kind: p.repoAccountId ? 'repo' : p.hostAccountId ? (provider === 'supabase' ? 'backend' : 'deployment') : 'manual', provider })
    }
    const lastCheck = new Map<string, Ev>(); for (const e of keyChecks as Ev[]) if (e.secretId) lastCheck.set(e.secretId, e) // oldest -> newest, so the last one wins
    const appName = new Map(apps.map(a => [a.id, a.name]))
    const key = (sec: (typeof secrets)[number]) => ({ id: sec.id, name: sec.name, service: sec.service, mask: mask(''), expiresAt: sec.expiresAt, status: (lastCheck.get(sec.id)?.data.status as string) ?? 'unchecked', models: ((lastCheck.get(sec.id)?.data.models as string[]) ?? []), appNames: secretApps.filter(x => x.secretId === sec.id).map(x => appName.get(x.appId)!).filter(Boolean).sort() })
    const worst = (xs: string[]) => (xs.includes('down') ? 'down' : xs.includes('slow') ? 'slow' : xs.includes('up') ? 'up' : 'none')
    const appViews = apps.map(a => {
      const ps = projects.filter(p => p.appId === a.id).map(p => pv.get(p.id)!); const ids = new Set(ps.map(p => p.id))
      const keys = secrets.filter(sec => secretApps.some(x => x.secretId === sec.id && x.appId === a.id)).map(key)
      return { id: a.id, name: a.name, notes: a.notes, status: worst(ps.map(p => p.status)), links: links.filter(l => l.appId === a.id), projects: ps, keys, usage: totalUsage((usageEvents as Ev[]).filter(e => (e.projectId && ids.has(e.projectId)) || e.data.app === a.name)) }
    })
    const services = new Set<string>([...secrets.map(s => s.service), ...(usageEvents as Ev[]).map(e => String(e.data.service ?? 'unknown'))])
    const llm = [...services].sort().map(service => {
      const ks = secrets.filter(s => s.service === service).map(key); const ev = (usageEvents as Ev[]).filter(e => String(e.data.service ?? 'unknown') === service)
      return { service, keys: ks, models: [...new Set(ks.flatMap(k => k.models))].sort(), usage: totalUsage(ev), byModel: usageBy(ev, 'model').slice(0, 8) }
    })
    return { apps: appViews, unassigned: projects.filter(p => !p.appId).map(p => pv.get(p.id)!), llm }
  }
}
