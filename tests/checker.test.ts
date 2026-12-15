import { describe, it, expect, vi, afterEach } from 'vitest'
import { checkUrl, evaluateIncident, type Check } from '@/lib/checker'

const mockFetch = (impl: () => Promise<Response>) => vi.stubGlobal('fetch', vi.fn(impl))
afterEach(() => vi.unstubAllGlobals())

describe('checkUrl', () => {
  it('200 fast = up', async () => { mockFetch(async () => new Response('ok', { status: 200 })); expect((await checkUrl('https://a.test')).status).toBe('up') })
  it('401/403 = up (reachable)', async () => { mockFetch(async () => new Response('', { status: 403 })); expect((await checkUrl('https://a.test')).status).toBe('up') })
  it('5xx = down', async () => { mockFetch(async () => new Response('', { status: 503 })); const r = await checkUrl('https://a.test'); expect(r.status).toBe('down'); expect(r.httpCode).toBe(503) })
  it('network error = down', async () => { mockFetch(async () => { throw new Error('ENOTFOUND') }); expect((await checkUrl('https://a.test')).status).toBe('down') })
  it('slow = slow', async () => { mockFetch(async () => { await new Promise(r => setTimeout(r, 60)); return new Response('ok') }); expect((await checkUrl('https://a.test', { slowMs: 30 })).status).toBe('slow') })
  it('timeout = down', async () => {
    vi.stubGlobal('fetch', vi.fn((_u: string, o: RequestInit) => new Promise((_, rej) => o.signal!.addEventListener('abort', () => rej(new Error('aborted'))))))
    expect((await checkUrl('https://a.test', { timeoutMs: 20 })).status).toBe('down')
  })
})

const c = (s: Check['status']): Check => ({ status: s })
describe('evaluateIncident', () => {
  it('3 consecutive down opens', () => expect(evaluateIncident([c('down'), c('down'), c('down')], false)).toBe('open'))
  it('2 down does not', () => expect(evaluateIncident([c('up'), c('down'), c('down')], false)).toBe('none'))
  it('already open stays quiet', () => expect(evaluateIncident([c('down'), c('down'), c('down')], true)).toBe('none'))
  it('up while open resolves', () => expect(evaluateIncident([c('down'), c('down'), c('up')], true)).toBe('resolve'))
  it('slow counts as up', () => expect(evaluateIncident([c('down'), c('slow')], true)).toBe('resolve'))
})

describe('deep health checks', () => {
  it('sends custom headers (e.g. the Vercel bypass) with the request', async () => {
    const f = vi.fn(async (_u: string, _i?: RequestInit) => new Response('{"ok":true}', { status: 200 })); vi.stubGlobal('fetch', f)
    await checkUrl('https://a.test/api/health', { deep: true, headers: { 'x-vercel-protection-bypass': 'sek' } })
    expect((f.mock.calls[0][1]!.headers as Record<string, string>)['x-vercel-protection-bypass']).toBe('sek')
  })
  it('ok:true is up', async () => { mockFetch(async () => new Response('{"ok":true,"checks":{"db":true}}', { status: 200 })); expect((await checkUrl('https://a.test', { deep: true })).status).toBe('up') })
  it('ok:false is down and names the failing checks', async () => {
    mockFetch(async () => new Response('{"ok":false,"checks":{"db":true,"groq":{"ok":false,"error":"401"},"cache":false}}', { status: 200 }))
    const r = await checkUrl('https://a.test', { deep: true }); expect(r.status).toBe('down'); expect(r.detail).toContain('groq'); expect(r.detail).toContain('cache'); expect(r.detail).not.toContain('db')
  })
  it('a failing sub-check counts even if ok is missing', async () => { mockFetch(async () => new Response('{"checks":{"db":false}}', { status: 200 })); expect((await checkUrl('https://a.test', { deep: true })).status).toBe('down') })
  it('a login wall (401/403) is down with a clear reason, not "up"', async () => {
    mockFetch(async () => new Response('<html>Vercel login</html>', { status: 401 })); const r = await checkUrl('https://a.test', { deep: true }); expect(r.status).toBe('down'); expect(r.detail).toMatch(/login wall|bypass/i)
  })
  it('a non-JSON 200 is down in deep mode (a healthy endpoint returns JSON)', async () => { mockFetch(async () => new Response('<html>home</html>', { status: 200 })); const r = await checkUrl('https://a.test', { deep: true }); expect(r.status).toBe('down'); expect(r.detail).toMatch(/JSON/i) })
  it('normal (non-deep) checks are unchanged: 401 still counts as reachable', async () => { mockFetch(async () => new Response('', { status: 401 })); expect((await checkUrl('https://a.test')).status).toBe('up') })
})
