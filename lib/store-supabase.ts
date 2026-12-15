import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { supabaseUrl, serviceRoleKey } from './supabaseEnv'
import type { Store, App, AppLink, ProviderAccount, Project, CheckRow, Incident, SecretRow, AlertLog, EventRow, EventKind } from './store'

const must = <T>(r: { data: T | null; error: any }): T => { if (r.error) throw new Error(r.error.message); return r.data as T }
const acc = (r: any): ProviderAccount => ({ id: r.id, provider: r.provider, label: r.label, encryptedToken: r.encrypted_token, status: r.status, canWrite: r.can_write })
const proj = (r: any): Project => ({ id: r.id, name: r.name, url: r.url, hostAccountId: r.host_account_id ?? undefined, repoAccountId: r.repo_account_id ?? undefined, hostRef: r.host_ref ?? undefined, notes: r.notes ?? undefined, autorecover: r.autorecover, externalKey: r.external_key ?? undefined, appId: r.app_id ?? undefined, healthUrl: r.health_url ?? undefined, bypassEncrypted: r.bypass_encrypted ?? undefined })
const inc = (r: any): Incident => ({ id: r.id, projectId: r.project_id, startedAt: r.started_at, resolvedAt: r.resolved_at ?? undefined, recoveryTried: r.recovery_tried })
const sec = (r: any): SecretRow => ({ id: r.id, projectId: r.project_id ?? undefined, name: r.name, service: r.service, encryptedValue: r.encrypted_value, expiresAt: r.expires_at ?? undefined, expiryAlerted: r.expiry_alerted })

export class SupabaseStore implements Store {
  constructor(private db: SupabaseClient) {}
  async addAccount(a: Omit<ProviderAccount, 'id'>) { return acc(must(await this.db.from('provider_accounts').insert({ provider: a.provider, label: a.label, encrypted_token: a.encryptedToken, status: a.status, can_write: a.canWrite }).select().single())) }
  async getAccount(id: string) { const r = must(await this.db.from('provider_accounts').select().eq('id', id).maybeSingle()); return r ? acc(r) : undefined }
  async listAccounts() { return must(await this.db.from('provider_accounts').select().order('created_at')).map(acc) }
  async updateAccount(id: string, p: Partial<ProviderAccount>) { must(await this.db.from('provider_accounts').update({ ...(p.status && { status: p.status }), ...(p.label && { label: p.label }) }).eq('id', id).select()) }
  async addProject(p: Omit<Project, 'id'>) { return proj(must(await this.db.from('projects').insert({ name: p.name, url: p.url, host_account_id: p.hostAccountId, repo_account_id: p.repoAccountId, host_ref: p.hostRef, notes: p.notes, autorecover: p.autorecover, external_key: p.externalKey }).select().single())) }
  async findProjectByKey(k: string) { const r = must(await this.db.from('projects').select().eq('external_key', k).maybeSingle()); return r ? proj(r) : undefined }
  async getProject(id: string) { const r = must(await this.db.from('projects').select().eq('id', id).maybeSingle()); return r ? proj(r) : undefined }
  async listProjects() { return must(await this.db.from('projects').select().order('name')).map(proj) }
  async addCheck(c: Omit<CheckRow, 'id'>) { must(await this.db.from('checks').insert({ project_id: c.projectId, status: c.status, latency_ms: c.latencyMs, http_code: c.httpCode, detail: c.detail, at: c.at }).select()) }
  async recentChecks(pid: string, n: number): Promise<CheckRow[]> {
    const rows = must(await this.db.from('checks').select().eq('project_id', pid).order('at', { ascending: false }).limit(n))
    return rows.reverse().map((r: any) => ({ id: r.id, projectId: r.project_id, status: r.status, latencyMs: r.latency_ms, httpCode: r.http_code ?? undefined, detail: r.detail ?? undefined, at: r.at }))
  }
  async openIncident(pid: string) {
    const r = await this.db.from('incidents').insert({ project_id: pid }).select().single()
    if (r.error?.code === '23505') return undefined // unique open-incident index: already open
    return inc(must(r))
  }
  async openIncidentFor(pid: string) { const r = must(await this.db.from('incidents').select().eq('project_id', pid).is('resolved_at', null).maybeSingle()); return r ? inc(r) : undefined }
  async resolveIncident(id: string) { must(await this.db.from('incidents').update({ resolved_at: new Date().toISOString() }).eq('id', id).select()) }
  async updateIncident(id: string, p: Partial<Incident>) { must(await this.db.from('incidents').update({ recovery_tried: p.recoveryTried }).eq('id', id).select()) }
  async listIncidents(pid: string) { return must(await this.db.from('incidents').select().eq('project_id', pid).order('started_at', { ascending: false })).map(inc) }
  async addSecret(s: Omit<SecretRow, 'id'>) { return sec(must(await this.db.from('secrets').insert({ project_id: s.projectId, name: s.name, service: s.service, encrypted_value: s.encryptedValue, expires_at: s.expiresAt }).select().single())) }
  async getSecret(id: string) { const r = must(await this.db.from('secrets').select().eq('id', id).maybeSingle()); return r ? sec(r) : undefined }
  async listSecrets(pid?: string) { let q = this.db.from('secrets').select(); if (pid) q = q.eq('project_id', pid); return must(await q).map(sec) }
  async updateSecret(id: string, p: Partial<SecretRow>) { must(await this.db.from('secrets').update({ expiry_alerted: p.expiryAlerted }).eq('id', id).select()) }
  async addEvent(e: Omit<EventRow, 'id'>) { must(await this.db.from('events').insert({ kind: e.kind, project_id: e.projectId, secret_id: e.secretId, at: e.at, data: e.data }).select()) }
  async listEvents(q: { kind?: EventKind; projectId?: string; secretId?: string; since?: string; limit?: number }): Promise<EventRow[]> {
    let b = this.db.from('events').select().order('at', { ascending: false }).limit(q.limit ?? 5000)
    if (q.kind) b = b.eq('kind', q.kind); if (q.projectId) b = b.eq('project_id', q.projectId); if (q.secretId) b = b.eq('secret_id', q.secretId); if (q.since) b = b.gte('at', q.since)
    return must(await b).reverse().map((r: any) => ({ id: r.id, kind: r.kind, projectId: r.project_id ?? undefined, secretId: r.secret_id ?? undefined, at: r.at, data: r.data ?? {} }))
  }
  async prune(c: { checks: string; events: string; logs: string }) {
    const del = async (table: string, iso: string, keepAnalysis = false) => {
      let q = this.db.from(table).delete({ count: 'exact' }).lt('at', iso); if (keepAnalysis) q = q.neq('kind', 'analysis')
      const r = await q; if (r.error) throw new Error(r.error.message); return r.count ?? 0
    }
    return { checks: await del('checks', c.checks), events: await del('events', c.events, true), logs: await del('alert_log', c.logs) }
  }
  async addApp(a: { name: string; notes?: string }): Promise<App> { const r = must(await this.db.from('apps').insert({ name: a.name, notes: a.notes }).select().single()) as any; return { id: r.id, name: r.name, notes: r.notes ?? undefined } }
  async listApps(): Promise<App[]> { return must(await this.db.from('apps').select().order('name')).map((r: any) => ({ id: r.id, name: r.name, notes: r.notes ?? undefined })) }
  async upsertLink(l: Omit<AppLink, 'id'>): Promise<AppLink> {
    const r = must(await this.db.from('app_links').upsert({ app_id: l.appId, kind: l.kind, label: l.label, url: l.url, ref: l.ref, provider: l.provider }, { onConflict: 'app_id,kind,label' }).select().single()) as any
    return { id: r.id, appId: r.app_id, kind: r.kind, label: r.label, url: r.url ?? undefined, ref: r.ref ?? undefined, provider: r.provider ?? undefined }
  }
  async listLinks(): Promise<AppLink[]> { return must(await this.db.from('app_links').select().order('label')).map((r: any) => ({ id: r.id, appId: r.app_id, kind: r.kind, label: r.label, url: r.url ?? undefined, ref: r.ref ?? undefined, provider: r.provider ?? undefined })) }
  async setProjectApp(projectId: string, appId: string | null) { must(await this.db.from('projects').update({ app_id: appId }).eq('id', projectId).select()) }
  async setProjectHealth(projectId: string, h: { healthUrl?: string | null; bypassEncrypted?: string | null }) {
    const patch: Record<string, unknown> = {}; if ('healthUrl' in h) patch.health_url = h.healthUrl ?? null; if ('bypassEncrypted' in h) patch.bypass_encrypted = h.bypassEncrypted ?? null
    must(await this.db.from('projects').update(patch).eq('id', projectId).select())
  }
  async linkSecret(secretId: string, appId: string) { must(await this.db.from('secret_apps').upsert({ secret_id: secretId, app_id: appId }, { onConflict: 'secret_id,app_id' }).select()) }
  async listSecretApps() { return must(await this.db.from('secret_apps').select()).map((r: any) => ({ secretId: r.secret_id, appId: r.app_id })) }
  private async dump(table: string, since?: string) {
    const out: unknown[] = []
    for (let from = 0; ; from += 1000) { // PostgREST returns at most 1000 rows per request
      let q = this.db.from(table).select().order('id').range(from, from + 999); if (since) q = q.gte('at', since)
      const rows = must(await q); out.push(...rows); if (rows.length < 1000) break
    }
    return out
  }
  async exportAll() {
    const since = new Date(Date.now() - 90 * 86_400_000).toISOString() // history tables: last 90 days
    return { provider_accounts: await this.dump('provider_accounts'), projects: await this.dump('projects'), secrets: await this.dump('secrets'), incidents: await this.dump('incidents'), alert_log: await this.dump('alert_log'), apps: await this.dump('apps'), app_links: await this.dump('app_links'), checks: await this.dump('checks', since), events: await this.dump('events', since) }
  }
  async log(a: Omit<AlertLog, 'id' | 'at'>) { must(await this.db.from('alert_log').insert({ project_id: a.projectId, kind: a.kind, detail: a.detail }).select()) }
  async listLog(pid?: string): Promise<AlertLog[]> { let q = this.db.from('alert_log').select().order('at', { ascending: false }).limit(100); if (pid) q = q.eq('project_id', pid); return must(await q).map((r: any) => ({ id: r.id, projectId: r.project_id ?? undefined, kind: r.kind, detail: r.detail, at: r.at })) }
}
export const serviceClient = () => createClient(supabaseUrl()!, serviceRoleKey()!, { auth: { persistSession: false } })
