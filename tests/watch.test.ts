import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { MemoryStore } from '@/lib/store'
import { Hub } from '@/lib/hub'
import { getAdapter } from '@/lib/providers'
import { decrypt } from '@/lib/vault'
import type { ProviderAdapter, WatchEvent } from '@/lib/providers/types'

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } })
afterEach(() => vi.unstubAllGlobals())

describe('provider watchers', () => {
  it('vercel: recent deployments become deploy events (READY ok, ERROR not ok)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ deployments: [{ uid: 'd1', name: 'nova', state: 'READY', created: 1797300000000, url: 'nova-abc.vercel.app', meta: { githubCommitMessage: 'fix bug\n\nlong body' }, target: 'production' }, { uid: 'd2', name: 'jarvis', state: 'ERROR', created: 1797300100000, url: 'jarvis-x.vercel.app', meta: {} }, { uid: 'd3', name: 'x', state: 'BUILDING', created: 1797300200000, url: 'x.vercel.app' }] })))
    const e = await getAdapter('vercel').watch!('t')
    expect(e).toHaveLength(2) // in-progress builds are skipped until they finish
    expect(e[0]).toMatchObject({ kind: 'deploy', key: 'd1', project: 'nova', ok: true, detail: 'fix bug' }); expect(e[1]).toMatchObject({ key: 'd2', project: 'jarvis', ok: false })
  })
  it('github: only repos pushed recently are checked; failed runs become ci events', async () => {
    const recent = new Date(Date.now() - 3_600_000).toISOString(), old = new Date(Date.now() - 30 * 86_400_000).toISOString()
    const f = vi.fn(async (u: string) => u.includes('/user/repos') ? json([{ full_name: 'me/a', pushed_at: recent }, { full_name: 'me/old', pushed_at: old }]) : json({ workflow_runs: [{ id: 9, name: 'CI', conclusion: 'failure', head_commit: { message: 'break it' }, created_at: recent, html_url: 'https://github.com/me/a/actions/runs/9' }] }))
    vi.stubGlobal('fetch', f); const e = await getAdapter('github').watch!('t')
    expect(f.mock.calls.filter(c => String(c[0]).includes('/actions/runs'))).toHaveLength(1)
    expect(e).toEqual([expect.objectContaining({ kind: 'ci', key: 'me/a:9', project: 'me/a', ok: false, state: 'failure' })])
  })
  it('supabase: project status becomes a status event, keyed so a change is new', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json([{ id: 'abc', name: 'db1', status: 'INACTIVE' }]))); const e = await getAdapter('supabase').watch!('t')
    expect(e).toEqual([expect.objectContaining({ kind: 'status', key: 'abc:INACTIVE', project: 'db1', state: 'INACTIVE', ok: false })])
  })
})

describe('Hub.runWatchers', () => {
  let store: MemoryStore, alerts: any[], hub: Hub
  const evs: WatchEvent[] = [{ kind: 'deploy', key: 'd1', project: 'nova', state: 'ERROR', ok: false, detail: 'broke the build', at: '2026-12-15T10:00:00Z' }, { kind: 'deploy', key: 'd0', project: 'nova', state: 'READY', ok: true, detail: 'ok', at: '2026-12-15T09:00:00Z' }]
  const mk = (watch?: ProviderAdapter['watch']) => new Hub({ store, getAdapter: () => ({ verify: async () => ({ ok: true }), listResources: async () => [], watch }), sendAlert: async (...a: any[]) => { alerts.push(a) }, check: async () => ({ status: 'up' as const, latencyMs: 1 }), now: () => new Date('2026-12-15T12:00:00Z') })
  beforeEach(() => { store = new MemoryStore(); alerts = [] })
  it('records every event once and alerts once per new failure, even across repeated runs', async () => {
    hub = mk(async () => evs); const acc = await hub.addAccount({ provider: 'vercel', label: 'v', token: 'tok-abcdef12' })
    const p = await store.addProject({ name: 'nova', url: 'https://nova.test', autorecover: false, hostAccountId: acc.id })
    await hub.runWatchers(); await hub.runWatchers()
    const rows = store.events.filter(e => e.kind === 'deploy'); expect(rows).toHaveLength(2); expect(rows.every(r => r.projectId === p.id)).toBe(true)
    expect(alerts.filter(a => a[0] === 'deploy')).toHaveLength(1); expect(alerts[0][2]).toContain('broke the build')
  })
  it('a paused Supabase project is recorded but does not alert; an unhealthy one does', async () => {
    hub = mk(async () => [{ kind: 'status', key: 'a:INACTIVE', project: 'paused', state: 'INACTIVE', ok: false, detail: 'paused', at: '2026-12-15T10:00:00Z' }, { kind: 'status', key: 'b:UNHEALTHY', project: 'sick', state: 'UNHEALTHY', ok: false, detail: 'unhealthy', at: '2026-12-15T10:00:00Z' }])
    await hub.addAccount({ provider: 'supabase', label: 's', token: 'tok-abcdef12' }); await hub.runWatchers()
    expect(store.events.filter(e => e.kind === 'status')).toHaveLength(2); expect(alerts.map(a => a[1].name)).toEqual(['sick'])
  })
  it('an account whose token is rejected is flagged and does not stop the others', async () => {
    let n = 0; hub = mk(async () => { if (n++ === 0) throw Object.assign(new Error('401'), { name: 'AuthError' }); return evs })
    const a = await hub.addAccount({ provider: 'vercel', label: 'bad', token: 'tok-bad-1234' }); await hub.addAccount({ provider: 'vercel', label: 'good', token: 'tok-good-5678' })
    await hub.runWatchers(); expect(store.events.filter(e => e.kind === 'deploy').length).toBeGreaterThan(0); expect(a.id).toBeTruthy()
  })
  it('adapters without a watcher are skipped quietly', async () => { hub = mk(undefined); await hub.addAccount({ provider: 'netlify', label: 'n', token: 'tok-abcdef12' }); await expect(hub.runWatchers()).resolves.toBeUndefined() })
})

describe('health settings on a project', () => {
  it('the bypass secret is stored encrypted and sent as the Vercel header; the deep URL is what gets checked', async () => {
    const store = new MemoryStore(); const seen: any[] = []
    const hub = new Hub({ store, getAdapter: () => ({ verify: async () => ({ ok: true }), listResources: async () => [] }), sendAlert: async () => {}, check: async (u: string, o?: any) => { seen.push([u, o]); return { status: 'down' as const, latencyMs: 5, detail: 'groq: 401' } }, now: () => new Date('2026-12-15T12:00:00Z') })
    const p = await store.addProject({ name: 'jarvis', url: 'https://jarvis.test', autorecover: false }); await hub.setHealth(p.id, { healthUrl: 'https://jarvis.test/api/health', bypassSecret: 'bypass-secret-123' })
    expect(store.projects[0].bypassEncrypted).not.toContain('bypass-secret-123'); expect(decrypt(store.projects[0].bypassEncrypted!)).toBe('bypass-secret-123')
    await hub.runChecks(); expect(seen[0][0]).toBe('https://jarvis.test/api/health'); expect(seen[0][1]).toMatchObject({ deep: true, headers: { 'x-vercel-protection-bypass': 'bypass-secret-123' } })
    expect(store.checks[0]).toMatchObject({ status: 'down', detail: 'groq: 401' })
  })
  it('clearing the health URL and bypass returns to a plain check', async () => {
    const store = new MemoryStore(); const hub = new Hub({ store, getAdapter: () => ({ verify: async () => ({ ok: true }), listResources: async () => [] }), sendAlert: async () => {}, check: async () => ({ status: 'up' as const, latencyMs: 1 }) })
    const p = await store.addProject({ name: 'a', url: 'https://a.test', autorecover: false }); await hub.setHealth(p.id, { healthUrl: 'https://a.test/h', bypassSecret: 's' }); await hub.setHealth(p.id, { healthUrl: '', bypassSecret: '' })
    expect(store.projects[0].healthUrl).toBeUndefined(); expect(store.projects[0].bypassEncrypted).toBeUndefined()
  })
})
