import { describe, it, expect, vi, afterEach } from 'vitest'
import { getAdapter } from '@/lib/providers'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
afterEach(() => vi.unstubAllGlobals())

describe('provider adapters', () => {
  it('github verify ok + 401', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ login: 'me' })))
    expect(await getAdapter('github').verify('t')).toEqual({ ok: true, identity: 'me' })
    vi.stubGlobal('fetch', vi.fn(async () => json({}, 401)))
    expect((await getAdapter('github').verify('bad')).ok).toBe(false)
  })
  it('github lists repos', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json([{ id: 1, full_name: 'me/app', homepage: 'https://app.test' }])))
    expect(await getAdapter('github').listResources('t')).toEqual([{ externalId: '1', name: 'me/app', url: 'https://app.test', kind: 'repo' }])
  })
  it('vercel maps projects', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ projects: [{ id: 'p1', name: 'shop' }] })))
    expect((await getAdapter('vercel').listResources('t'))[0]).toMatchObject({ externalId: 'p1', url: 'https://shop.vercel.app' })
  })
  it('netlify maps sites + redeploy posts a build', async () => {
    const f = vi.fn(async () => json([{ id: 's1', name: 'blog', ssl_url: 'https://blog.test' }])); vi.stubGlobal('fetch', f)
    expect((await getAdapter('netlify').listResources('t'))[0].url).toBe('https://blog.test')
    f.mockResolvedValueOnce(json({})); await getAdapter('netlify').redeploy!('t', 's1')
    expect((f.mock.calls.at(-1) as any[])[1]).toMatchObject({ method: 'POST' })
  })
  it('supabase maps projects', async () => {
    vi.stubGlobal('fetch', vi.fn(async (..._a: any[]) => json([{ id: 'abc', name: 'db1' }])))
    expect((await getAdapter('supabase').listResources('t'))[0].kind).toBe('db')
  })
  it('non-auth server error throws', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({}, 500)))
    await expect(getAdapter('github').listResources('t')).rejects.toThrow('500')
  })

  describe('cloudflare zones + pages + workers', () => {
    const route = (over: Record<string, () => Response> = {}) => vi.stubGlobal('fetch', vi.fn(async (u: string) => {
      const table: Record<string, () => Response> = {
        '/client/v4/accounts?': () => json({ success: true, result: [{ id: 'a1' }] }),
        '/client/v4/zones': () => json({ success: true, result: [{ id: 'z', name: 'x.com' }] }),
        '/pages/projects': () => json({ success: true, result: [{ name: 'docs', subdomain: 'docs.pages.dev', domains: ['docs.pages.dev', 'd.example.com'] }] }),
        '/workers/scripts': () => json({ success: true, result: [{ id: 'api' }] }),
        '/workers/subdomain': () => json({ success: true, result: { subdomain: 'me' } }),
        ...over,
      }
      const hit = Object.keys(table).find(k => u.includes(k)); return hit ? table[hit]() : json({}, 404)
    }))
    it('lists zones, Pages projects and Workers with distinct ids', async () => {
      route(); const r = await getAdapter('cloudflare').listResources('t')
      expect(r).toEqual(expect.arrayContaining([
        { externalId: 'z', name: 'x.com', url: 'https://x.com', kind: 'site' },
        { externalId: 'pages:a1:docs', name: 'docs (Pages)', url: 'https://d.example.com', kind: 'site' },
        { externalId: 'worker:a1:api', name: 'api (Worker)', url: 'https://api.me.workers.dev', kind: 'worker' },
      ])); expect(r).toHaveLength(3)
    })
    it('a token missing Workers scope still returns the rest', async () => {
      route({ '/workers/scripts': () => json({}, 403 as number) }); const r = await getAdapter('cloudflare').listResources('t')
      expect(r.map(x => x.kind).sort()).toEqual(['site', 'site'])
    })
    it('all sources rejected -> auth error surfaces', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => json({}, 401)))
      await expect(getAdapter('cloudflare').listResources('t')).rejects.toThrow('401')
    })
  })

  describe('railway', () => {
    const gql = (data: unknown, errors?: unknown) => vi.stubGlobal('fetch', vi.fn(async () => json(errors ? { errors } : { data })))
    it('verify ok / not authorized', async () => {
      gql({ me: { name: 'k', email: 'k@x.com' } }); expect(await getAdapter('railway').verify('t')).toEqual({ ok: true, identity: 'k@x.com' })
      gql(null, [{ message: 'Not Authorized' }]); expect((await getAdapter('railway').verify('bad')).ok).toBe(false)
    })
    it('lists one resource per service with a public domain, preferring custom domains', async () => {
      gql({ projects: { edges: [{ node: { id: 'p1', name: 'shop', environments: { edges: [{ node: { serviceInstances: { edges: [
        { node: { serviceId: 's1', serviceName: 'web', domains: { serviceDomains: [{ domain: 'web.up.railway.app' }], customDomains: [{ domain: 'shop.example.com' }] } } },
        { node: { serviceId: 's2', serviceName: 'worker', domains: { serviceDomains: [], customDomains: [] } } },
      ] } } }] } } }] } })
      expect(await getAdapter('railway').listResources('t')).toEqual([{ externalId: 'p1:s1', name: 'shop / web', url: 'https://shop.example.com', kind: 'site' }])
    })
    it('GraphQL auth error becomes AuthError on list', async () => {
      gql(null, [{ message: 'Not Authorized' }]); await expect(getAdapter('railway').listResources('bad')).rejects.toThrow(/401|authorized/i)
    })
  })

  describe('more hosts', () => {
    const routed = (table: Record<string, unknown>) => vi.stubGlobal('fetch', vi.fn(async (u: string) => { const k = Object.keys(table).find(x => u.includes(x)); return k ? json(table[k]) : json({}, 404) }))
    it('render: web services only (no URL = not monitorable)', async () => {
      routed({ '/v1/services': [{ cursor: 'c', service: { id: 'srv-1', name: 'api', serviceDetails: { url: 'https://api.onrender.com' } } }, { cursor: 'd', service: { id: 'srv-2', name: 'cron', serviceDetails: {} } }] })
      expect(await getAdapter('render').listResources('t')).toEqual([{ externalId: 'srv-1', name: 'api', url: 'https://api.onrender.com', kind: 'site' }])
    })
    it('heroku: trims trailing slash', async () => {
      routed({ '/apps': [{ id: 'h1', name: 'my-app', web_url: 'https://my-app.herokuapp.com/' }] })
      expect((await getAdapter('heroku').listResources('t'))[0]).toMatchObject({ externalId: 'h1', url: 'https://my-app.herokuapp.com' })
    })
    it('digitalocean: apps with a live_url', async () => {
      routed({ '/v2/apps': { apps: [{ id: 'd1', spec: { name: 'site' }, live_url: 'https://site.ondigitalocean.app' }, { id: 'd2', spec: { name: 'x' } }] } })
      expect(await getAdapter('digitalocean').listResources('t')).toEqual([{ externalId: 'd1', name: 'site', url: 'https://site.ondigitalocean.app', kind: 'site' }])
    })
    it('huggingface: spaces for the token owner, with hf.space URL', async () => {
      routed({ 'whoami-v2': { name: 'kush' }, '/api/spaces': [{ id: 'kush/My_Space' }] })
      expect(await getAdapter('huggingface').listResources('t')).toEqual([{ externalId: 'kush/My_Space', name: 'My_Space', url: 'https://kush-my-space.hf.space', kind: 'site' }])
    })
    it('new hosts report a rejected token as not ok', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => json({}, 401)))
      for (const p of ['render', 'heroku', 'digitalocean', 'huggingface'] as const) expect((await getAdapter(p).verify('bad')).ok).toBe(false)
    })
  })
})
