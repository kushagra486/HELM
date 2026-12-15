import type { Provider } from './providers/types'
import type { CheckStatus } from './checker'

export type ProviderAccount = { id: string; provider: Provider; label: string; encryptedToken: string; status: 'ok' | 'needs_attention'; canWrite: boolean }
export type AppLinkKind = 'repo' | 'deployment' | 'backend' | 'llm' | 'worker' | 'other'
export type App = { id: string; name: string; notes?: string }
export type AppLink = { id: string; appId: string; kind: AppLinkKind; label: string; url?: string; ref?: string; provider?: string }
export type Project = { id: string; appId?: string; healthUrl?: string; bypassEncrypted?: string; name: string; url: string; hostAccountId?: string; repoAccountId?: string; hostRef?: string; notes?: string; autorecover: boolean; externalKey?: string }
export type CheckRow = { id: string; projectId: string; status: CheckStatus; latencyMs: number; httpCode?: number; detail?: string; at: string }
export type Incident = { id: string; projectId: string; startedAt: string; resolvedAt?: string; recoveryTried?: boolean }
export type SecretRow = { id: string; projectId?: string; name: string; service: string; encryptedValue: string; expiresAt?: string; expiryAlerted?: boolean }
export type EventKind = 'usage' | 'error' | 'login' | 'hub_login' | 'keycheck' | 'analysis' | 'deploy' | 'ci' | 'status'
export type EventRow = { id: string; kind: EventKind; projectId?: string; secretId?: string; at: string; data: Record<string, any> }
export type AlertLog = { id: string; projectId?: string; kind: string; at: string; detail: string }

export interface Store {
  addAccount(a: Omit<ProviderAccount, 'id'>): Promise<ProviderAccount>
  getAccount(id: string): Promise<ProviderAccount | undefined>
  listAccounts(): Promise<ProviderAccount[]>
  updateAccount(id: string, patch: Partial<ProviderAccount>): Promise<void>
  addProject(p: Omit<Project, 'id'>): Promise<Project>
  findProjectByKey(key: string): Promise<Project | undefined>
  getProject(id: string): Promise<Project | undefined>
  listProjects(): Promise<Project[]>
  addCheck(c: Omit<CheckRow, 'id'>): Promise<void>
  recentChecks(projectId: string, n: number): Promise<CheckRow[]> // oldest -> newest
  /** Returns the new incident, or undefined if one is already open (atomic). */
  openIncident(projectId: string): Promise<Incident | undefined>
  openIncidentFor(projectId: string): Promise<Incident | undefined>
  resolveIncident(id: string): Promise<void>
  updateIncident(id: string, patch: Partial<Incident>): Promise<void>
  listIncidents(projectId: string): Promise<Incident[]>
  addSecret(s: Omit<SecretRow, 'id'>): Promise<SecretRow>
  getSecret(id: string): Promise<SecretRow | undefined>
  listSecrets(projectId?: string): Promise<SecretRow[]>
  updateSecret(id: string, patch: Partial<SecretRow>): Promise<void>
  addEvent(e: Omit<EventRow, 'id'>): Promise<void>
  /** oldest -> newest */
  listEvents(q: { kind?: EventKind; projectId?: string; secretId?: string; since?: string; limit?: number }): Promise<EventRow[]>
  addApp(a: { name: string; notes?: string }): Promise<App>
  listApps(): Promise<App[]>
  /** One link per app + kind + label: re-adding updates it instead of duplicating. */
  upsertLink(l: Omit<AppLink, 'id'>): Promise<AppLink>
  listLinks(): Promise<AppLink[]>
  setProjectApp(projectId: string, appId: string | null): Promise<void>
  /** null clears a value; leaving a key out leaves it as it is. */
  setProjectHealth(projectId: string, h: { healthUrl?: string | null; bypassEncrypted?: string | null }): Promise<void>
  linkSecret(secretId: string, appId: string): Promise<void>
  listSecretApps(): Promise<{ secretId: string; appId: string }[]>
  /** Delete history older than the cutoffs (ISO). Analysis snapshots are kept forever. Returns rows removed. */
  prune(cut: { checks: string; events: string; logs: string }): Promise<{ checks: number; events: number; logs: number }>
  /** Everything needed to rebuild the app, secrets still encrypted. */
  exportAll(): Promise<Record<string, unknown[]>>
  log(a: Omit<AlertLog, 'id' | 'at'>): Promise<void>
  listLog(projectId?: string): Promise<AlertLog[]>
}

export class MemoryStore implements Store {
  accounts: ProviderAccount[] = []; projects: Project[] = []; checks: CheckRow[] = []
  incidents: Incident[] = []; secrets: SecretRow[] = []; logs: AlertLog[] = []
  private n = 0; private id = () => `id${++this.n}`
  async addAccount(a: Omit<ProviderAccount, 'id'>) { const r = { ...a, id: this.id() }; this.accounts.push(r); return r }
  async getAccount(id: string) { return this.accounts.find(a => a.id === id) }
  async listAccounts() { return this.accounts }
  async updateAccount(id: string, p: Partial<ProviderAccount>) { Object.assign(this.accounts.find(a => a.id === id)!, p) }
  async addProject(p: Omit<Project, 'id'>) { const r = { ...p, id: this.id() }; this.projects.push(r); return r }
  async findProjectByKey(k: string) { return this.projects.find(p => p.externalKey === k) }
  async getProject(id: string) { return this.projects.find(p => p.id === id) }
  async listProjects() { return this.projects }
  async addCheck(c: Omit<CheckRow, 'id'>) { this.checks.push({ ...c, id: this.id() }) }
  async recentChecks(pid: string, n: number) { return this.checks.filter(c => c.projectId === pid).slice(-n) }
  async openIncident(pid: string) {
    if (this.incidents.some(i => i.projectId === pid && !i.resolvedAt)) return undefined
    const i = { id: this.id(), projectId: pid, startedAt: new Date().toISOString() }; this.incidents.push(i); return i
  }
  async openIncidentFor(pid: string) { return this.incidents.find(i => i.projectId === pid && !i.resolvedAt) }
  async resolveIncident(id: string) { this.incidents.find(i => i.id === id)!.resolvedAt = new Date().toISOString() }
  async updateIncident(id: string, p: Partial<Incident>) { Object.assign(this.incidents.find(i => i.id === id)!, p) }
  async listIncidents(pid: string) { return this.incidents.filter(i => i.projectId === pid) }
  async addSecret(s: Omit<SecretRow, 'id'>) { const r = { ...s, id: this.id() }; this.secrets.push(r); return r }
  async getSecret(id: string) { return this.secrets.find(s => s.id === id) }
  async listSecrets(pid?: string) { return this.secrets.filter(s => !pid || s.projectId === pid) }
  async updateSecret(id: string, p: Partial<SecretRow>) { Object.assign(this.secrets.find(s => s.id === id)!, p) }
  async exportAll() { return { provider_accounts: this.accounts, projects: this.projects, checks: this.checks, incidents: this.incidents, secrets: this.secrets, events: this.events, alert_log: this.logs, apps: this.apps, app_links: this.links, secret_apps: this.secretApps } }
  events: EventRow[] = []
  apps: App[] = []; links: AppLink[] = []; secretApps: { secretId: string; appId: string }[] = []
  async addApp(a: { name: string; notes?: string }) { const r = { id: this.id(), name: a.name, notes: a.notes }; this.apps.push(r); return r }
  async listApps() { return this.apps }
  async upsertLink(l: Omit<AppLink, 'id'>) {
    const e = this.links.find(x => x.appId === l.appId && x.kind === l.kind && x.label === l.label)
    if (e) { Object.assign(e, l); return e }
    const r = { ...l, id: this.id() }; this.links.push(r); return r
  }
  async listLinks() { return this.links }
  async setProjectApp(projectId: string, appId: string | null) { const p = this.projects.find(x => x.id === projectId); if (p) p.appId = appId ?? undefined }
  async setProjectHealth(projectId: string, h: { healthUrl?: string | null; bypassEncrypted?: string | null }) { const p = this.projects.find(x => x.id === projectId); if (!p) return; if ('healthUrl' in h) p.healthUrl = h.healthUrl ?? undefined; if ('bypassEncrypted' in h) p.bypassEncrypted = h.bypassEncrypted ?? undefined }
  async linkSecret(secretId: string, appId: string) { if (!this.secretApps.some(x => x.secretId === secretId && x.appId === appId)) this.secretApps.push({ secretId, appId }) }
  async listSecretApps() { return this.secretApps }
  async prune(c: { checks: string; events: string; logs: string }) {
    const n = { checks: this.checks.length, events: this.events.length, logs: this.logs.length }
    this.checks = this.checks.filter(x => x.at >= c.checks)
    this.events = this.events.filter(e => e.kind === 'analysis' || e.at >= c.events)
    this.logs = this.logs.filter(l => l.at >= c.logs)
    return { checks: n.checks - this.checks.length, events: n.events - this.events.length, logs: n.logs - this.logs.length }
  }
  async addEvent(e: Omit<EventRow, 'id'>) { this.events.push({ ...e, id: this.id() }) }
  async listEvents(q: { kind?: EventKind; projectId?: string; secretId?: string; since?: string; limit?: number }) {
    const r = this.events.filter(e => (!q.kind || e.kind === q.kind) && (!q.projectId || e.projectId === q.projectId) && (!q.secretId || e.secretId === q.secretId) && (!q.since || e.at >= q.since))
      .sort((a, b) => a.at.localeCompare(b.at)); return q.limit ? r.slice(-q.limit) : r
  }
  async log(a: Omit<AlertLog, 'id' | 'at'>) { this.logs.push({ ...a, id: this.id(), at: new Date().toISOString() }) }
  async listLog(pid?: string) { return this.logs.filter(l => !pid || l.projectId === pid) }
}
