import { describe, it, expect, beforeEach } from 'vitest'
import { MemoryStore } from '@/lib/store'
import { Hub } from '@/lib/hub'

let store: MemoryStore, hub: Hub
const mk = () => new Hub({ store, getAdapter: () => ({ verify: async () => ({ ok: true }), listResources: async () => [] }), sendAlert: async () => {}, check: async () => ({ status: 'up', latencyMs: 1 }), now: () => new Date('2026-12-15T12:00:00Z') })
beforeEach(() => { store = new MemoryStore(); hub = mk() })

describe('apps', () => {
  it('creating an app twice (any capitalisation) gives one app', async () => {
    const a = await hub.createApp('Nova'); const b = await hub.createApp(' nova ', 'again'); expect(b.id).toBe(a.id); expect(store.apps).toHaveLength(1)
  })
  it('links are added once per kind+label (no duplicates when re-seeded)', async () => {
    const a = await hub.createApp('Nova'); await hub.addLink(a.id, { kind: 'repo', label: 'kushagra486/Nova', url: 'https://github.com/kushagra486/Nova' }); await hub.addLink(a.id, { kind: 'repo', label: 'kushagra486/Nova' })
    expect(store.links).toHaveLength(1)
  })
  it('attaching a project to an app is idempotent and moves it out of "unassigned"', async () => {
    const a = await hub.createApp('Nova'); const p = await store.addProject({ name: 'nova', url: 'https://nova.test', autorecover: false })
    expect((await hub.overview()).unassigned.map(x => x.id)).toEqual([p.id])
    await hub.attachProject(p.id, a.id); await hub.attachProject(p.id, a.id)
    const o = await hub.overview(); expect(o.unassigned).toHaveLength(0); expect(o.apps[0].projects.map(x => x.id)).toEqual([p.id])
  })
  it('one key can serve several apps; its models and status come from the latest key check', async () => {
    const a = await hub.createApp('Jarvis'), b = await hub.createApp('Nyaya')
    const k = await hub.addSecret({ name: 'GROQ_API_KEY', service: 'groq', value: 'gsk-test-1234' }); await hub.linkKey(k.id, a.id); await hub.linkKey(k.id, b.id); await hub.linkKey(k.id, b.id)
    await store.addEvent({ kind: 'keycheck', secretId: k.id, at: '2026-12-15T10:00:00Z', data: { status: 'active', models: ['llama-3.3-70b', 'gemma2-9b'] } })
    await store.addEvent({ kind: 'keycheck', secretId: k.id, at: '2026-12-15T11:00:00Z', data: { status: 'invalid', models: [] } })
    const o = await hub.overview()
    for (const app of o.apps) expect(app.keys).toEqual([expect.objectContaining({ name: 'GROQ_API_KEY', service: 'groq', status: 'invalid', mask: '••••••••' })])
    const g = o.llm.find(x => x.service === 'groq')!; expect(g.keys).toHaveLength(1); expect(g.keys[0].appNames.sort()).toEqual(['Jarvis', 'Nyaya'])
  })
  it('token usage is totalled per app and per provider across all of its projects', async () => {
    const a = await hub.createApp('Jarvis'); const p1 = await store.addProject({ name: 'j1', url: 'https://j1.test', autorecover: false }), p2 = await store.addProject({ name: 'j2', url: 'https://j2.test', autorecover: false })
    await hub.attachProject(p1.id, a.id); await hub.attachProject(p2.id, a.id)
    await store.addEvent({ kind: 'usage', projectId: p1.id, at: '2026-12-14T10:00:00Z', data: { service: 'groq', model: 'llama', tokensIn: 100, tokensOut: 50, costUsd: 0.01, ok: true } })
    await store.addEvent({ kind: 'usage', projectId: p2.id, at: '2026-12-14T11:00:00Z', data: { service: 'groq', model: 'llama', tokensIn: 10, tokensOut: 5, ok: false } })
    await store.addEvent({ kind: 'usage', projectId: p1.id, at: '2026-10-01T11:00:00Z', data: { service: 'groq', tokensIn: 999999, tokensOut: 1, ok: true } }) // older than 30 days
    const o = await hub.overview(); expect(o.apps[0].usage).toMatchObject({ calls: 2, tokens: 165, errors: 1 }); expect(o.llm.find(x => x.service === 'groq')!.usage).toMatchObject({ calls: 2, tokens: 165 })
  })
  it('app status is down if any project has an open incident, otherwise up/none', async () => {
    const a = await hub.createApp('X'); const p = await store.addProject({ name: 'x', url: 'https://x.test', autorecover: false }); await hub.attachProject(p.id, a.id)
    expect((await hub.overview()).apps[0].status).toBe('none')
    await store.addCheck({ projectId: p.id, status: 'up', latencyMs: 1, at: '2026-12-15T11:00:00Z' }); expect((await hub.overview()).apps[0].status).toBe('up')
    await store.openIncident(p.id); expect((await hub.overview()).apps[0].status).toBe('down')
  })
  it('a shared key can have no project; expiry alerts still work for it', async () => {
    const alerts: any[] = []; hub = new Hub({ store, getAdapter: () => ({ verify: async () => ({ ok: true }), listResources: async () => [] }), sendAlert: async (...a: any[]) => { alerts.push(a) }, check: async () => ({ status: 'up', latencyMs: 1 }), now: () => new Date('2026-12-15T12:00:00Z') })
    await hub.addSecret({ name: 'K', service: 'openai', value: 'sk-x-1234', expiresAt: '2026-12-20T00:00:00Z' }); await hub.checkExpiries(); expect(alerts.filter(a => a[0] === 'expiring')).toHaveLength(1)
  })
})

describe('no duplicates', () => {
  it('a URL shared by a repo and its deployment is checked once, on the deployment', async () => {
    const calls: string[] = []
    hub = new Hub({ store, getAdapter: () => ({ verify: async () => ({ ok: true }), listResources: async () => [] }), sendAlert: async () => {}, check: async (u: string) => { calls.push(u); return { status: 'up' as const, latencyMs: 1 } }, now: () => new Date('2026-12-15T12:00:00Z') })
    const gh = await store.addAccount({ provider: 'github', label: 'g', encryptedToken: 'x', status: 'ok', canWrite: false }), vc = await store.addAccount({ provider: 'vercel', label: 'v', encryptedToken: 'x', status: 'ok', canWrite: false })
    const repo = await store.addProject({ name: 'owner/nova', url: 'https://nova.test', autorecover: false, repoAccountId: gh.id }); const site = await store.addProject({ name: 'nova', url: 'https://nova.test', autorecover: false, hostAccountId: vc.id })
    await hub.runChecks(); expect(calls).toEqual(['https://nova.test'])
    expect(store.checks.map(c => c.projectId)).toEqual([site.id]); expect(store.checks.some(c => c.projectId === repo.id)).toBe(false)
  })
  it('two manual projects with the same URL are also checked once', async () => {
    const calls: string[] = []; hub = new Hub({ store, getAdapter: () => ({ verify: async () => ({ ok: true }), listResources: async () => [] }), sendAlert: async () => {}, check: async (u: string) => { calls.push(u); return { status: 'up' as const, latencyMs: 1 } } })
    await store.addProject({ name: 'a', url: 'https://same.test', autorecover: false }); await store.addProject({ name: 'b', url: 'https://same.test/', autorecover: false }); await hub.runChecks(); expect(calls).toHaveLength(1)
  })
})

describe('auto-assign on import', () => {
  const importer = (names: string[]) => new Hub({ store, getAdapter: () => ({ verify: async () => ({ ok: true }), listResources: async () => names.map((n, i) => ({ externalId: `r${i}`, name: n, url: `https://x${i}.test`, kind: 'site' as const })) }), sendAlert: async () => {}, check: async () => ({ status: 'up' as const, latencyMs: 1 }) })
  it('a new import joins the app whose name matches (ignoring owner, case, spaces and dashes)', async () => {
    const nova = await hub.createApp('Nova'), office = await hub.createApp('Bharat AI Office'), sudha = await hub.createApp('Sudha Vatika')
    hub = importer(['kushagra486/Nova', 'BharatAi-office', 'Sudha-Vatika-', 'random-thing'])
    const acc = await hub.addAccount({ provider: 'github', label: 'g', token: 'tok-abcdef12' }); await hub.importFromAccount(acc.id)
    const by = (n: string) => store.projects.find(p => p.name === n)!.appId
    expect(by('kushagra486/Nova')).toBe(nova.id); expect(by('BharatAi-office')).toBe(office.id); expect(by('Sudha-Vatika-')).toBe(sudha.id); expect(by('random-thing')).toBeUndefined()
  })
  it('re-importing never moves a project you already assigned', async () => {
    const nova = await hub.createApp('Nova'), other = await hub.createApp('Other'); hub = importer(['Nova'])
    const acc = await hub.addAccount({ provider: 'github', label: 'g', token: 'tok-abcdef12' }); await hub.importFromAccount(acc.id)
    await hub.attachProject(store.projects[0].id, other.id); await hub.importFromAccount(acc.id)
    expect(store.projects[0].appId).toBe(other.id); expect(nova.id).not.toBe(other.id)
  })
})

describe('overview resource kinds', () => {
  it('labels each resource as repo, deployment, backend or manual, with its provider', async () => {
    const a = await hub.createApp('Nova')
    const gh = await store.addAccount({ provider: 'github', label: 'g', encryptedToken: 'x', status: 'ok', canWrite: false }), vc = await store.addAccount({ provider: 'vercel', label: 'v', encryptedToken: 'x', status: 'ok', canWrite: false }), sb = await store.addAccount({ provider: 'supabase', label: 's', encryptedToken: 'x', status: 'ok', canWrite: false })
    for (const p of [{ name: 'r', repoAccountId: gh.id }, { name: 'd', hostAccountId: vc.id }, { name: 'b', hostAccountId: sb.id }, { name: 'm' }]) { const x = await store.addProject({ ...p, url: '', autorecover: false }); await hub.attachProject(x.id, a.id) }
    const r = (await hub.overview()).apps[0].projects; expect(r.map(x => [x.name, x.kind, x.provider])).toEqual([['r', 'repo', 'github'], ['d', 'deployment', 'vercel'], ['b', 'backend', 'supabase'], ['m', 'manual', undefined]])
  })
})

describe('reports from apps (shared key, app name)', () => {
  it('stores the report under the app, links the key by name, and counts it in the app usage', async () => {
    const a = await hub.createApp('Jarvis'); const k = await hub.addSecret({ name: 'GROQ_API_KEY', service: 'groq', value: 'gsk-test-1234' }); await hub.linkKey(k.id, a.id)
    await hub.ingestForApp(' jarvis ', { kind: 'usage', service: 'groq', model: 'llama-3.3-70b', keyName: 'GROQ_API_KEY', tokensIn: 100, tokensOut: 20, ok: true, latencyMs: 400 })
    const e = store.events[0]; expect(e).toMatchObject({ kind: 'usage', secretId: k.id }); expect(e.data.app).toBe('Jarvis')
    const o = await hub.overview(); expect(o.apps[0].usage).toMatchObject({ calls: 1, tokens: 120 }); expect(o.llm.find(x => x.service === 'groq')!.usage.tokens).toBe(120)
  })
  it('rejects an unknown app and an unknown kind, and drops anything that looks like a secret', async () => {
    await hub.createApp('Jarvis')
    await expect(hub.ingestForApp('Nope', { kind: 'usage' })).rejects.toThrow(/unknown app/i); await expect(hub.ingestForApp('Jarvis', { kind: 'weird' } as any)).rejects.toThrow(/kind/i)
    await hub.ingestForApp('Jarvis', { kind: 'usage', model: 'm', tokensIn: 1, tokensOut: 1, apiKey: 'sk-LEAK-1234', authorization: 'Bearer LEAK', prompt: 'my private prompt' } as any)
    expect(JSON.stringify(store.events)).not.toMatch(/LEAK|private prompt/)
  })
  it('error reports are grouped with the app named', async () => {
    await hub.createApp('Nova'); await hub.ingestForApp('Nova', { kind: 'error', message: 'User 5 not found', route: '/api/x' }); await hub.ingestForApp('Nova', { kind: 'error', message: 'User 9 not found' })
    const { groupErrors } = await import('@/lib/analysis'); const g = groupErrors(store.events as any); expect(g[0]).toMatchObject({ count: 2, apps: ['Nova'] })
  })
})
