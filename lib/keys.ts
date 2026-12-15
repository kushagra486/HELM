export type KeyStatus = 'active' | 'invalid' | 'rate_limited' | 'error' | 'unchecked'

const probes: Record<string, (k: string) => [string, RequestInit]> = {
  openai: k => ['https://api.openai.com/v1/models', { headers: { authorization: `Bearer ${k}` } }],
  anthropic: k => ['https://api.anthropic.com/v1/models', { headers: { 'x-api-key': k, 'anthropic-version': '2023-06-01' } }],
  gemini: k => ['https://generativelanguage.googleapis.com/v1beta/models', { headers: { 'x-goog-api-key': k } }],
  openrouter: k => ['https://openrouter.ai/api/v1/auth/key', { headers: { authorization: `Bearer ${k}` } }],
  mistral: k => ['https://api.mistral.ai/v1/models', { headers: { authorization: `Bearer ${k}` } }],
  together: k => ['https://api.together.xyz/v1/models', { headers: { authorization: `Bearer ${k}` } }],
  deepseek: k => ['https://api.deepseek.com/models', { headers: { authorization: `Bearer ${k}` } }],
  xai: k => ['https://api.x.ai/v1/models', { headers: { authorization: `Bearer ${k}` } }],
  huggingface: k => ['https://huggingface.co/api/whoami-v2', { headers: { authorization: `Bearer ${k}` } }],
  github: k => ['https://api.github.com/user', { headers: { authorization: `Bearer ${k}`, 'user-agent': 'Helm' } }],
  groq: k => ['https://api.groq.com/openai/v1/models', { headers: { authorization: `Bearer ${k}` } }],
}
export const knownServices = Object.keys(probes)

/** Model ids from a provider's list-models response (deduplicated, at most 100). */
export const parseModels = (service: string, body: unknown): string[] => {
  const s = service.toLowerCase(); const b = body as any; let ids: unknown[] = []
  if (s === 'gemini') ids = Array.isArray(b?.models) ? b.models.map((m: any) => String(m?.name ?? '').replace(/^models\//, '')) : []
  else if (['openai', 'anthropic', 'groq', 'mistral', 'deepseek', 'xai'].includes(s)) ids = Array.isArray(b?.data) ? b.data.map((m: any) => m?.id) : []
  else if (s === 'together') ids = Array.isArray(b) ? b.map((m: any) => m?.id) : []
  return [...new Set(ids.filter((x): x is string => typeof x === 'string' && x.length > 0))].slice(0, 100)
}

/** Cheap read-only call (list models / key info). Never sends a prompt, so it costs nothing. */
export const validateKey = async (service: string, key: string): Promise<{ status: KeyStatus; detail?: string; models?: string[] }> => {
  const probe = probes[service.toLowerCase()]
  if (!probe) return { status: 'unchecked' }
  try {
    const [url, init] = probe(key)
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(10_000) })
    if (res.ok) return { status: 'active', models: parseModels(service, await res.json().catch(() => null)) }
    if (res.status === 401 || res.status === 403) return { status: 'invalid', detail: `HTTP ${res.status}` }
    if (res.status === 429) return { status: 'rate_limited', detail: 'HTTP 429' }
    return { status: 'error', detail: `HTTP ${res.status}` }
  } catch (e) { return { status: 'error', detail: (e as Error).message } }
}
