import { describe, it, expect, vi, beforeEach } from 'vitest'
import { MemoryStore } from '@/lib/store'
import { Hub } from '@/lib/hub'
import { decrypt } from '@/lib/vault'
import { AuthError, type ProviderAdapter } from '@/lib/providers/types'

const adapter = (over: Partial<ProviderAdapter> = {}): ProviderAdapter => ({
  verify: async () => ({ ok: true, identity: 'me' }),
  listResources: async () => [{ externalId: 'x1', name: 'shop', url: 'https://shop.test', kind: 'site' }],
  ...over,
})

let store: MemoryStore, alerts: any[], hub: Hub, check: any
const mk = (ad = adapter(), storage?: any, storageBudget?: any) => new Hub({ store, storage, storageBudget, getAdapter: () => ad, sendAlert: async (...a: any[]) => { alerts.push(a) }, check: (u: string) => check(u), now: () => new Date('2026-12-15T00:00:00Z') })
beforeEach(() => { store = new MemoryStore(); alerts = []; check = vi.fn(async () => ({ status: 'up', latencyMs: 50, httpCode: 200 })); hub = mk() })

describe('accounts', () => {
  it('stores encrypted token and returns only a mask', async () => {
    const a = await hub.addAccount({ provider: 'vercel', label: 'Vercel A', token: 'tok_abcdef1234' })
    expect(JSON.stringify(a)).not.toContain('tok_abcdef1234'); expect(a.tokenMask).toBe('••••1234')
    expect(decrypt(store.accounts[0].encryptedToken)).toBe('tok_abcdef1234')
  })
  it('rejects a token that fails verify', async () => {
    hub = mk(adapter({ verify: async () => ({ ok: false }) }))
    await expect(hub.addAccount({ provider: 'github', label: 'x', token: 'bad' })).rejects.toThrow(/verify/i)
    expect(store.accounts).toHaveLength(0)
  })
  it('same project name in two accounts does not collide; import is idempotent', async () => {
    const a = await hub.addAccount({ provider: 'vercel', label: 'A', token: 'aaaa1111' })
    const b = await hub.addAccount({ provider: 'vercel', label: 'B', token: 'bbbb2222' })
    await hub.importFromAccount(a.id); await hub.importFromAccount(b.id); await hub.importFromAccount(a.id)
    expect(store.projects).toHaveLength(2)
    expect(new Set(store.projects.map(p => p.hostAccountId)).size).toBe(2)
  })
  it('revoked token marks only that account needs_attention', async () => {
    const a = await hub.addAccount({ provider: 'vercel', label: 'A', token: 'aaaa1111' })
    const b = await hub.addAccount({ provider: 'vercel', label: 'B', token: 'bbbb2222' })
    let calls = 0
    hub = mk(adapter({ listResources: async () => { if (calls++ === 0) throw new AuthError('401'); return [] } }))
    await hub.importFromAccount(a.id).catch(() => {}); await hub.importFromAccount(b.id)
    expect((await store.getAccount(a.id))!.status).toBe('needs_attention'); expect((await store.getAccount(b.id))!.status).toBe('ok')
  })
})

describe('auto-sync', () => {
  const byToken = (): ProviderAdapter => {
    let n2 = 2
    return adapter({ listResources: async (t: string) => {
      if (t === 'badtoken1') throw new AuthError('401')
      return Array.from({ length: n2 }, (_, i) => ({ externalId: `r${i}`, name: `app${i}`, url: `https://app${i}.test`, kind: 'site' as const }))
        .concat(t === 'grow222' ? [{ externalId: 'new', name: 'fresh', url: 'https://fresh.test', kind: 'site' as const }] : [])
    } })
  }
  it('imports from every account, keeps going past a broken one, and logs what it found', async () => {
    hub = mk(byToken())
    const bad = await hub.addAccount({ provider: 'vercel', label: 'dead trial', token: 'badtoken1' }).catch(() => null)
    expect(bad).toBeTruthy()
    await hub.addAccount({ provider: 'netlify', label: 'good', token: 'goodtoken2' })
    const r = await hub.syncAll()
    expect(r).toMatchObject({ accounts: 2, added: 2, failed: 1 })
    expect(store.accounts.find(a => a.label === 'dead trial')!.status).toBe('needs_attention')
    expect(store.logs.some(l => l.kind === 'sync:added')).toBe(true); expect(store.logs.some(l => l.kind === 'sync:failed')).toBe(true)
  })
  it('second sync adds only new projects (no duplicates)', async () => {
    hub = mk(byToken()); await hub.addAccount({ provider: 'vercel', label: 'g', token: 'grow222' })
    // first sync adds 3 (2 + fresh); a repeat adds none
    expect((await hub.syncAll()).added).toBe(3); expect((await hub.syncAll()).added).toBe(0); expect(store.projects).toHaveLength(3)
  })
  it('no accounts is a no-op', async () => expect(await hub.syncAll()).toEqual({ accounts: 0, added: 0, failed: 0 }))
})

describe('cron', () => {
  const seed = () => store.addProject({ name: 'shop', url: 'https://shop.test', autorecover: false })
  it('opens exactly one incident and alert after 3 downs, even when run concurrently', async () => {
    await seed(); check.mockResolvedValue({ status: 'down', latencyMs: 10 })
    await hub.runChecks(); await hub.runChecks()
    await Promise.all([hub.runChecks(), hub.runChecks()])
    expect(store.incidents).toHaveLength(1)
    expect(alerts.filter(a => a[0] === 'down')).toHaveLength(1)
  })
  it('sends one recovered alert', async () => {
    await seed(); check.mockResolvedValue({ status: 'down', latencyMs: 10 })
    for (let i = 0; i < 3; i++) await hub.runChecks()
    check.mockResolvedValue({ status: 'up', latencyMs: 10 }); await hub.runChecks(); await hub.runChecks()
    expect(alerts.filter(a => a[0] === 'recovered')).toHaveLength(1)
    expect(store.incidents[0].resolvedAt).toBeTruthy()
  })
})

describe('recovery', () => {
  const setup = async (autorecover: boolean, redeploy?: any) => {
    hub = mk(adapter({ redeploy }))
    const acc = await hub.addAccount({ provider: 'vercel', label: 'A', token: 'aaaa1111', canWrite: true })
    const p = await store.addProject({ name: 's', url: 'https://s.test', autorecover, hostAccountId: acc.id, hostRef: 'prj1' })
    check.mockResolvedValue({ status: 'down', latencyMs: 1 }); return p
  }
  it('skips when autorecover is off', async () => { const rd = vi.fn(); await setup(false, rd); for (let i = 0; i < 3; i++) await hub.runChecks(); expect(rd).not.toHaveBeenCalled() })
  it('redeploys once per incident when on', async () => { const rd = vi.fn(async () => {}); await setup(true, rd); for (let i = 0; i < 6; i++) await hub.runChecks(); expect(rd).toHaveBeenCalledTimes(1); expect(store.logs.some(l => l.kind === 'recovery:redeployed')).toBe(true) })
  it('skips + says manual when host cannot redeploy', async () => { await setup(true, undefined); for (let i = 0; i < 3; i++) await hub.runChecks(); expect(store.logs.some(l => l.kind === 'recovery:skipped')).toBe(true) })
})

describe('secrets', () => {
  it('lists masks only', async () => {
    const p = await store.addProject({ name: 'p', url: 'https://p.test', autorecover: false })
    await hub.addSecret({ projectId: p.id, name: 'OPENAI_KEY', service: 'openai', value: 'sk-live-9999' })
    const l = await hub.listSecrets(p.id); expect(JSON.stringify(l)).not.toContain('sk-live'); expect(l[0].mask).toBe('••••9999')
  })
  it('reveal needs recent re-auth', async () => {
    const p = await store.addProject({ name: 'p', url: 'https://p.test', autorecover: false })
    const s = await hub.addSecret({ projectId: p.id, name: 'K', service: 'x', value: 'value-1234' })
    await expect(hub.revealSecret(s.id, new Date('2026-12-14T23:00:00Z'))).rejects.toThrow(/re-auth/i)
    expect(await hub.revealSecret(s.id, new Date('2026-12-14T23:58:00Z'))).toBe('value-1234')
  })
  it('expiring within 14 days alerts once', async () => {
    const p = await store.addProject({ name: 'p', url: 'https://p.test', autorecover: false })
    await hub.addSecret({ projectId: p.id, name: 'K', service: 'x', value: 'v-1234', expiresAt: '2026-12-20T00:00:00Z' })
    await hub.checkExpiries(); await hub.checkExpiries()
    expect(alerts.filter(a => a[0] === 'expiring')).toHaveLength(1)
  })
})

describe('backup to object storage', () => {
  const fakeStorage = (initial: string[] = [], size = 1) => {
    const objs = new Map<string, Uint8Array>(initial.map(k => [k, new Uint8Array(size)]))
    return { objs, put: vi.fn(async (k: string, b: Uint8Array) => { objs.set(k, b) }), list: async (prefix: string) => [...objs.keys()].filter(k => k.startsWith(prefix)).map(key => ({ key, size: objs.get(key)!.length, modified: '' })), delete: vi.fn(async (k: string) => { objs.delete(k) }), get: async (k: string) => objs.get(k)! }
  }
  it('skips cleanly when no storage is configured', async () => expect(await hub.runBackup()).toEqual({ skipped: true }))
  it('uploads a gzip of all tables; secrets and tokens stay encrypted', async () => {
    const { gunzipSync } = await import('node:zlib'); const fs = fakeStorage(); hub = mk(adapter(), fs)
    const acc = await hub.addAccount({ provider: 'vercel', label: 'A', token: 'tok_plaintext_9999' })
    const p = await store.addProject({ name: 'p', url: 'https://p.test', autorecover: false, hostAccountId: acc.id })
    await hub.addSecret({ projectId: p.id, name: 'K', service: 'openai', value: 'sk-live-plain-1234' })
    const r = await hub.runBackup(); expect(r).toMatchObject({ ok: true, key: 'backups/2026-12-15.json.gz' })
    const text = gunzipSync(Buffer.from(fs.objs.get('backups/2026-12-15.json.gz')!)).toString()
    expect(text).not.toContain('tok_plaintext_9999'); expect(text).not.toContain('sk-live-plain-1234')
    const j = JSON.parse(text); expect(j.tables.projects).toHaveLength(1); expect(j.tables.secrets[0].encryptedValue).toMatch(/^v1:/); expect(j.version).toBe(1)
  })
  it('keeps only the newest 14 backups', async () => {
    const old = Array.from({ length: 20 }, (_, i) => `backups/2026-11-${String(i + 1).padStart(2, '0')}.json.gz`); const fs = fakeStorage(old); hub = mk(adapter(), fs)
    await hub.runBackup(); const keys = [...fs.objs.keys()].filter(k => k.startsWith('backups/')); expect(keys).toHaveLength(14); expect(keys).toContain('backups/2026-12-15.json.gz'); expect(keys).not.toContain('backups/2026-11-01.json.gz')
  })
  it('an upload failure is logged, never thrown', async () => {
    const fs = fakeStorage(); fs.put.mockRejectedValueOnce(new Error('403 from bucket')); hub = mk(adapter(), fs)
    expect(await hub.runBackup()).toMatchObject({ ok: false }); expect(store.logs.some(l => l.kind === 'backup:failed')).toBe(true)
  })
})

describe('retention pruning', () => {
  const day = (n: number) => new Date(new Date('2026-12-15T00:00:00Z').getTime() - n * 86_400_000).toISOString()
  it('removes old checks/events/logs, keeps recent ones and every analysis snapshot', async () => {
    const p = await store.addProject({ name: 'p', url: 'https://p.test', autorecover: false })
    await store.addCheck({ projectId: p.id, status: 'up', latencyMs: 1, at: day(45) }); await store.addCheck({ projectId: p.id, status: 'up', latencyMs: 1, at: day(5) })
    await store.addEvent({ kind: 'usage', at: day(120), data: {} }); await store.addEvent({ kind: 'usage', at: day(10), data: {} }); await store.addEvent({ kind: 'analysis', at: day(300), data: {} })
    const r = await hub.runPrune()
    expect(r).toEqual({ checks: 1, events: 1, logs: 0 })
    expect(store.checks).toHaveLength(1); expect(store.events.map(e => e.kind).sort()).toEqual(['analysis', 'usage'])
  })
  it('is safe on an empty database', async () => expect(await hub.runPrune()).toEqual({ checks: 0, events: 0, logs: 0 }))
})

describe('storage budget (R2 free tier guard)', () => {
  const sized = (n: number, size: number) => Array.from({ length: n }, (_, i) => `backups/2026-11-${String(i + 1).padStart(2, '0')}.json.gz`).map(k => [k, size] as const)
  const fakeSt = (entries: (readonly [string, number])[]) => {
    const objs = new Map<string, Uint8Array>(entries.map(([k, n]) => [k, new Uint8Array(n)]))
    return { objs, put: vi.fn(async (k: string, b: Uint8Array) => { objs.set(k, b) }), list: async (p: string) => [...objs.keys()].filter(k => k.startsWith(p)).map(key => ({ key, size: objs.get(key)!.length, modified: '' })), delete: vi.fn(async (k: string) => { objs.delete(k) }), get: async (k: string) => objs.get(k)! }
  }
  const budget = { warnBytes: 5_000, maxBytes: 10_000 }
  it('alerts once when usage crosses the warning level, not again the same week', async () => {
    const st = fakeSt(sized(3, 3_000)); hub = mk(adapter(), st, budget)   // 9,000 existing >= warn 5,000
    await hub.runBackup(); await hub.runBackup()
    expect(alerts.filter(a => a[0] === 'storage')).toHaveLength(1); expect(store.logs.some(l => l.kind === 'storage:warn')).toBe(true)
  })
  it('stays quiet while well under the warning level', async () => {
    hub = mk(adapter(), fakeSt(sized(1, 100)), budget); await hub.runBackup(); expect(alerts.filter(a => a[0] === 'storage')).toHaveLength(0)
  })
  it('drops the oldest backups to stay under the hard cap, keeping at least 3', async () => {
    const st = fakeSt(sized(5, 3_000)); hub = mk(adapter(), st, budget)   // 15,000 > 10,000
    const r = await hub.runBackup(); expect(r).toMatchObject({ ok: true })
    const keys = [...st.objs.keys()]; expect(keys).not.toContain('backups/2026-11-01.json.gz'); expect(keys.length).toBeGreaterThanOrEqual(3)
    expect([...st.objs.values()].reduce((a, b) => a + b.length, 0)).toBeLessThanOrEqual(10_000)
  })
  it('refuses to upload (and alerts) if it can never fit', async () => {
    const st = fakeSt(sized(3, 6_000)); hub = mk(adapter(), st, budget)   // 3 x 6,000 and min-keep 3
    const r = await hub.runBackup(); expect(r).toMatchObject({ ok: false }); expect(st.put).not.toHaveBeenCalled()
    expect(alerts.some(a => a[0] === 'storage')).toBe(true); expect(store.logs.some(l => l.kind === 'backup:failed')).toBe(true)
  })
})
