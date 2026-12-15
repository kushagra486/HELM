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
  it('cloudflare + supabase map', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ success: true, result: [{ id: 'z', name: 'x.com' }] })))
    expect((await getAdapter('cloudflare').listResources('t'))[0].url).toBe('https://x.com')
    vi.stubGlobal('fetch', vi.fn(async (..._a: any[]) => json([{ id: "abc", name: "db1" }])))
    expect((await getAdapter('supabase').listResources('t'))[0].kind).toBe('db')
  })
  it('non-auth server error throws', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({}, 500)))
    await expect(getAdapter('github').listResources('t')).rejects.toThrow('500')
  })
})
