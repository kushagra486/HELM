import { describe, it, expect, vi, afterEach } from 'vitest'
import { tick } from '@/worker/src/index'

afterEach(() => vi.unstubAllGlobals())
const env = { HELM_URL: 'https://helm.example.com/', CRON_SECRET: 's3cret' }

describe('scheduler worker', () => {
  it('calls the check endpoint with the bearer secret (no double slash)', async () => {
    const f = vi.fn(async (_u: string, _i?: RequestInit) => new Response('{}', { status: 200 })); vi.stubGlobal('fetch', f)
    await tick(env)
    expect(f).toHaveBeenCalledTimes(1); expect(f.mock.calls[0][0]).toBe('https://helm.example.com/api/cron/check'); expect((f.mock.calls[0][1]!.headers as Record<string, string>).authorization).toBe('Bearer s3cret')
  })
  it('retries once on a server error, then succeeds', async () => {
    const f = vi.fn().mockResolvedValueOnce(new Response('', { status: 502 })).mockResolvedValueOnce(new Response('{}', { status: 200 })); vi.stubGlobal('fetch', f)
    await tick(env); expect(f).toHaveBeenCalledTimes(2)
  })
  it('throws after two failures so the failed run shows in Cloudflare', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 500 })))
    await expect(tick(env)).rejects.toThrow(/500/)
  })
  it('does not retry an auth failure and never leaks the secret in the error', async () => {
    const f = vi.fn(async () => new Response('', { status: 401 })); vi.stubGlobal('fetch', f)
    const e = (await tick(env).catch(x => x)) as Error; expect(f).toHaveBeenCalledTimes(1); expect(e.message).toContain('401'); expect(e.message).not.toContain('s3cret')
  })
  it('fails clearly when misconfigured', async () => { await expect(tick({ HELM_URL: '', CRON_SECRET: '' })).rejects.toThrow(/not configured/i) })
})
