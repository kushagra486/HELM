export type KeyStatus = 'active' | 'invalid' | 'rate_limited' | 'error' | 'unchecked'

const probes: Record<string, (k: string) => [string, RequestInit]> = {
  openai: k => ['https://api.openai.com/v1/models', { headers: { authorization: `Bearer ${k}` } }],
  anthropic: k => ['https://api.anthropic.com/v1/models', { headers: { 'x-api-key': k, 'anthropic-version': '2023-06-01' } }],
  gemini: k => ['https://generativelanguage.googleapis.com/v1beta/models', { headers: { 'x-goog-api-key': k } }],
  openrouter: k => ['https://openrouter.ai/api/v1/auth/key', { headers: { authorization: `Bearer ${k}` } }],
  groq: k => ['https://api.groq.com/openai/v1/models', { headers: { authorization: `Bearer ${k}` } }],
}
export const knownServices = Object.keys(probes)

/** Cheap read-only call (list models / key info). Never sends a prompt, so it costs nothing. */
export const validateKey = async (service: string, key: string): Promise<{ status: KeyStatus; detail?: string }> => {
  const probe = probes[service.toLowerCase()]
  if (!probe) return { status: 'unchecked' }
  try {
    const [url, init] = probe(key)
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(10_000) })
    if (res.ok) return { status: 'active' }
    if (res.status === 401 || res.status === 403) return { status: 'invalid', detail: `HTTP ${res.status}` }
    if (res.status === 429) return { status: 'rate_limited', detail: 'HTTP 429' }
    return { status: 'error', detail: `HTTP ${res.status}` }
  } catch (e) { return { status: 'error', detail: (e as Error).message } }
}
