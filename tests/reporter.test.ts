import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
// @ts-expect-error plain ES module shipped for copying into other repos
import { reportUsage, reportError, trackChat, usageFromChat, healthBody, healthResponse, HELM_URL } from '../docs/reporter/helm-report.mjs'

const sent = () => vi.fn(async (_u: string, _i?: RequestInit) => new Response('{}', { status: 202 }))
beforeEach(() => { process.env.HELM_KEY = 'shared-key-123456789' })
afterEach(() => { vi.unstubAllGlobals(); delete process.env.HELM_KEY })

describe('helm reporter', () => {
  it('does nothing without HELM_KEY', async () => { delete process.env.HELM_KEY; const f = sent(); vi.stubGlobal('fetch', f); await reportUsage({ service: 'groq' }); expect(f).not.toHaveBeenCalled() })
  it('posts to Helm with the key header and the app name', async () => {
    const f = sent(); vi.stubGlobal('fetch', f); await reportUsage({ service: 'groq', model: 'm', tokensIn: 1, tokensOut: 2 })
    expect(f.mock.calls[0][0]).toBe(`${HELM_URL}/api/report`); const init = f.mock.calls[0][1]!; expect((init.headers as Record<string, string>)['x-helm-key']).toBe('shared-key-123456789')
    expect(JSON.parse(String(init.body))).toMatchObject({ kind: 'usage', service: 'groq', tokensIn: 1, tokensOut: 2 })
  })
  it('never throws when Helm is down', async () => { vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline') })); await expect(reportUsage({})).resolves.toBeUndefined(); await expect(reportError(new Error('x'))).resolves.toBeUndefined() })
  it('usageFromChat reads OpenAI-style token counts', () => expect(usageFromChat({ model: 'm', usage: { prompt_tokens: 10, completion_tokens: 4 } })).toEqual({ model: 'm', tokensIn: 10, tokensOut: 4 }))
  it('trackChat returns the response untouched, reports tokens, and never sends the prompt or reply', async () => {
    const f = sent(); vi.stubGlobal('fetch', f)
    const upstream = new Response(JSON.stringify({ model: 'llama', usage: { prompt_tokens: 7, completion_tokens: 3 }, choices: [{ message: { content: 'SECRET REPLY' } }] }), { status: 200 })
    const res = await trackChat('groq', 'x', 'GROQ_API_KEY', async () => upstream)
    expect(res).toBe(upstream); expect((await res.json()).choices[0].message.content).toBe('SECRET REPLY') // still readable by the caller
    const body = JSON.parse(String(f.mock.calls[0][1]!.body)); expect(body).toMatchObject({ kind: 'usage', service: 'groq', model: 'llama', keyName: 'GROQ_API_KEY', tokensIn: 7, tokensOut: 3, ok: true }); expect(JSON.stringify(body)).not.toContain('SECRET')
  })
  it('trackChat reports a failed call and rethrows', async () => {
    const f = sent(); vi.stubGlobal('fetch', f); await expect(trackChat('openai', 'm', 'OPENAI_API_KEY', async () => { throw new Error('boom') })).rejects.toThrow('boom')
    expect(JSON.parse(String(f.mock.calls[0][1]!.body))).toMatchObject({ ok: false, error: 'boom' })
  })
  it('an HTTP error response is reported as not ok', async () => {
    const f = sent(); vi.stubGlobal('fetch', f); await trackChat('groq', 'm', 'K', async () => new Response('{}', { status: 429 })); expect(JSON.parse(String(f.mock.calls[0][1]!.body)).ok).toBe(false)
  })
  it('healthBody is ok only when every check passes', () => {
    expect(healthBody({ db: true, groq: true }).ok).toBe(true); expect(healthBody({ db: true, groq: false }).ok).toBe(false); expect(healthBody({ db: { ok: false, error: '401' } }).ok).toBe(false); expect(healthBody({}).ok).toBe(true)
  })
  it('healthResponse is JSON with no caching', async () => { const r = healthResponse({ db: true }); expect(r.headers.get('cache-control')).toBe('no-store'); expect(await r.json()).toEqual({ ok: true, checks: { db: true } }) })
})
