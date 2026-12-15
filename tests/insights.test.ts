import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { countByDay, groupErrors, usageByDay, usageBy, loginSummary, uptimeStats, checksByHour, type Ev } from '@/lib/analysis'
import { validateKey } from '@/lib/keys'
import { MemoryStore } from '@/lib/store'
import { Hub } from '@/lib/hub'
import { ingestToken } from '@/lib/ingest'

const ev = (kind: string, at: string, data: any = {}, extra: any = {}): Ev => ({ kind: kind as any, at, data, ...extra })

describe('analysis', () => {
  it('groups errors by normalized fingerprint', () => {
    const g = groupErrors([ev('error', '2026-12-14T10:00:00Z', { message: 'User 123 not found' }, { projectId: 'p' }), ev('error', '2026-12-15T10:00:00Z', { message: 'User 456 not found' }, { projectId: 'p' }), ev('error', '2026-12-15T11:00:00Z', { message: 'Boom' }, { projectId: 'q' })])
    expect(g[0]).toMatchObject({ count: 2, firstSeen: '2026-12-14T10:00:00Z', lastSeen: '2026-12-15T10:00:00Z' }); expect(g).toHaveLength(2)
  })
  it('usage by day sums tokens, cost, errors', () => {
    const d = usageByDay([ev('usage', '2026-12-15T01:00:00Z', { tokensIn: 10, tokensOut: 5, costUsd: 0.01, ok: true }), ev('usage', '2026-12-15T02:00:00Z', { tokensIn: 1, tokensOut: 1, costUsd: 0.5, ok: false })])
    expect(d).toEqual([{ day: '2026-12-15', calls: 2, tokensIn: 11, tokensOut: 6, costUsd: 0.51, errors: 1 }])
  })
  it('usage by model', () => {
    const r = usageBy([ev('usage', 't', { model: 'a', tokensIn: 1, tokensOut: 1, ok: true }), ev('usage', 't', { model: 'a', tokensIn: 1, tokensOut: 1, ok: true }), ev('usage', 't', { model: 'b', tokensIn: 1, tokensOut: 1, ok: true })], 'model')
    expect(r[0]).toMatchObject({ key: 'a', calls: 2 })
  })
  it('login summary: failures, failed by ip, new ips', () => {
    const s = loginSummary([ev('hub_login', '2026-12-01T00:00:00Z', { ok: true, ip: '1.1.1.1' }), ev('hub_login', '2026-12-15T00:00:00Z', { ok: false, ip: '9.9.9.9' }), ev('hub_login', '2026-12-15T01:00:00Z', { ok: false, ip: '9.9.9.9' }), ev('hub_login', '2026-12-15T02:00:00Z', { ok: true, ip: '2.2.2.2' })], new Date('2026-12-15T12:00:00Z'))
    expect(s).toMatchObject({ total: 4, failed: 2, failedByIp: [{ ip: '9.9.9.9', count: 2 }] }); expect(s.newIps.sort()).toEqual(['2.2.2.2', '9.9.9.9'])
  })
  it('uptime stats + hourly buckets; empty input safe', () => {
    const cs = [{ status: 'up', latencyMs: 100, at: '2026-12-15T01:10:00Z' }, { status: 'down', latencyMs: 10, at: '2026-12-15T01:20:00Z' }, { status: 'up', latencyMs: 300, at: '2026-12-15T02:10:00Z' }] as any
    expect(uptimeStats(cs)).toMatchObject({ pct: 66.7, checks: 3 }); expect(checksByHour(cs)).toHaveLength(2)
    expect(uptimeStats([])).toMatchObject({ pct: null, checks: 0 })
  })
})

describe('countByDay', () => {
  it('splits ok/bad per day, sorted; empty safe', () => {
    const r = countByDay([ev('hub_login', '2026-12-15T01:00:00Z', { ok: false }), ev('hub_login', '2026-12-14T01:00:00Z', { ok: true }), ev('hub_login', '2026-12-15T02:00:00Z', { ok: true })], e => e.data.ok === false)
    expect(r).toEqual([{ day: '2026-12-14', ok: 1, bad: 0 }, { day: '2026-12-15', ok: 1, bad: 1 }]); expect(countByDay([])).toEqual([])
  })
})

describe('validateKey', () => {
  afterEach(() => vi.unstubAllGlobals())
  const st = (s: number) => vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: s })))
  it('200 active, 401 invalid, 429 rate_limited, 500 error', async () => {
    st(200); expect((await validateKey('openai', 'k')).status).toBe('active')
    st(401); expect((await validateKey('anthropic', 'k')).status).toBe('invalid')
    st(429); expect((await validateKey('gemini', 'k')).status).toBe('rate_limited')
    st(500); expect((await validateKey('openrouter', 'k')).status).toBe('error')
  })
  it.each(['mistral', 'together', 'deepseek', 'xai', 'huggingface', 'github'])('%s key: 200 active, 401 invalid', async svc => {
    st(200); expect((await validateKey(svc, 'k')).status).toBe('active'); st(401); expect((await validateKey(svc, 'k')).status).toBe('invalid')
  })
  it('network failure = error, unknown service = unchecked', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('x') })); expect((await validateKey('groq', 'k')).status).toBe('error')
    expect((await validateKey('some-random-svc', 'k')).status).toBe('unchecked')
  })
})

describe('hub insights', () => {
  let store: MemoryStore, alerts: any[], hub: Hub
  beforeEach(() => { store = new MemoryStore(); alerts = []; hub = new Hub({ store, getAdapter: () => ({ verify: async () => ({ ok: true }), listResources: async () => [] }), sendAlert: async (...a: any[]) => { alerts.push(a) }, check: async () => ({ status: 'up', latencyMs: 1 }), now: () => new Date('2026-12-15T12:00:00Z') }) })
  it('ingest rejects bad token, accepts good, rejects unknown kind', async () => {
    const p = await store.addProject({ name: 'p', url: 'https://p.test', autorecover: false })
    await expect(hub.ingest(p.id, 'nope', { kind: 'error', message: 'x' })).rejects.toThrow(/token/i)
    await hub.ingest(p.id, ingestToken(p.id), { kind: 'error', message: 'x' }); expect(store.events).toHaveLength(1)
    await expect(hub.ingest(p.id, ingestToken(p.id), { kind: 'weird' } as any)).rejects.toThrow(/kind/i)
  })
  it('ingest never stores secret-looking fields from usage payloads', async () => {
    const p = await store.addProject({ name: 'p', url: 'https://p.test', autorecover: false })
    await hub.ingest(p.id, ingestToken(p.id), { kind: 'usage', model: 'm', tokensIn: 1, tokensOut: 1, ok: true, apiKey: 'sk-should-not-persist', authorization: 'Bearer x' } as any)
    expect(JSON.stringify(store.events)).not.toContain('sk-should-not-persist'); expect(JSON.stringify(store.events)).not.toContain('Bearer x')
  })
  it('key check records status and alerts only on transition to invalid', async () => {
    const p = await store.addProject({ name: 'p', url: 'https://p.test', autorecover: false })
    await hub.addSecret({ projectId: p.id, name: 'OPENAI', service: 'openai', value: 'sk-abcd1234' })
    let s = 200; vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: s })))
    await hub.checkKeys(); s = 401; await hub.checkKeys(); await hub.checkKeys()
    expect(store.events.filter(e => e.kind === 'keycheck').map(e => e.data.status)).toEqual(['active', 'invalid', 'invalid'])
    expect(alerts.filter(a => a[0] === 'key')).toHaveLength(1); vi.unstubAllGlobals()
  })
  it('records why a hub login failed, without the password', async () => {
    await hub.recordHubLogin({ ok: false, ip: '1.1.1.1', ua: 'x', email: 'a@x.com', reason: 'not_owner' })
    const e = store.events.find(x => x.kind === 'hub_login')!; expect(e.data.reason).toBe('not_owner'); expect(JSON.stringify(e)).not.toMatch(/password/i)
  })
  it('records hub logins and stores an analysis snapshot', async () => {
    await hub.recordHubLogin({ ok: false, ip: '9.9.9.9', ua: 'x' }); await hub.runAnalysis()
    expect(store.events.some(e => e.kind === 'hub_login')).toBe(true); expect(store.events.at(-1)!.kind).toBe('analysis')
  })
})
