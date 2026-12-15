import { encrypt, decrypt, mask } from './vault'
import { evaluateIncident, type Check } from './checker'
import { AuthError, type Provider, type ProviderAdapter } from './providers/types'
import type { Store, Project, ProviderAccount } from './store'

export type AlertKind = 'down' | 'recovered' | 'expiring'
export type HubDeps = {
  store: Store
  getAdapter: (p: Provider) => ProviderAdapter
  sendAlert: (kind: AlertKind, project: Project, detail: string) => Promise<void>
  check: (url: string) => Promise<{ status: Check['status']; latencyMs: number; httpCode?: number }>
  now?: () => Date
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
}
