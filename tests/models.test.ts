import { describe, it, expect, vi, afterEach } from 'vitest'
import { parseModels, validateKey } from '@/lib/keys'

afterEach(() => vi.unstubAllGlobals())
describe('parseModels', () => {
  it('openai-style { data: [{ id }] }', () => expect(parseModels('openai', { data: [{ id: 'gpt-4o' }, { id: 'gpt-4o-mini' }] })).toEqual(['gpt-4o', 'gpt-4o-mini']))
  it('groq / mistral / deepseek / xai / anthropic use the same shape', () => { for (const s of ['groq', 'mistral', 'deepseek', 'xai', 'anthropic']) expect(parseModels(s, { data: [{ id: 'm1' }] })).toEqual(['m1']) })
  it('together returns a bare array', () => expect(parseModels('together', [{ id: 'a/b' }])).toEqual(['a/b']))
  it("gemini { models: [{ name: 'models/x' }] } strips the prefix", () => expect(parseModels('gemini', { models: [{ name: 'models/gemini-2.0-flash' }] })).toEqual(['gemini-2.0-flash']))
  it('unknown service, junk or empty bodies give an empty list; the list is capped and deduplicated', () => {
    expect(parseModels('github', { login: 'x' })).toEqual([]); expect(parseModels('openai', null)).toEqual([]); expect(parseModels('openai', { data: 'nope' })).toEqual([])
    const many = { data: Array.from({ length: 200 }, (_, i) => ({ id: `m${i % 150}` })) }; const r = parseModels('openai', many); expect(r.length).toBe(100); expect(new Set(r).size).toBe(100)
  })
})
describe('validateKey returns the available models', () => {
  it('active key with models', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: [{ id: 'llama-3.3-70b' }] }), { status: 200 })))
    expect(await validateKey('groq', 'k')).toMatchObject({ status: 'active', models: ['llama-3.3-70b'] })
  })
  it('a non-JSON 200 is still active, with no models', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('ok', { status: 200 }))); expect(await validateKey('openai', 'k')).toMatchObject({ status: 'active', models: [] })
  })
})
