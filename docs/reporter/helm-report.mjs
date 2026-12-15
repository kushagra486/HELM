// Helm reporter: copy this one file into an app. No dependencies. Works in Node 18+, Vercel functions and edge runtimes.
//
// Safe by design: it never throws, never delays a request by more than ~1.5 s, does nothing unless HELM_KEY is set,
// and never sends prompts, responses, API keys or request bodies. Only counts, model names, timings and error text.
//
// Set per app:   APP  (the app's name in Helm, e.g. "Jarvis")
// Set in Vercel: HELM_KEY  (the one shared reporting key; same value in every app)

export const HELM_URL = 'https://helm-kushagra486s-projects.vercel.app'
export const APP = 'CHANGE ME'

const key = () => (typeof process !== 'undefined' && process.env ? process.env.HELM_KEY : undefined)

const post = async (body, app = APP, url = HELM_URL) => {
  const k = key(); if (!k) return
  try {
    await fetch(`${url}/api/report`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-helm-key': k }, body: JSON.stringify({ app, ...body }), signal: AbortSignal.timeout(1500) })
  } catch { /* reporting must never break the app */ }
}

export const reportUsage = u => post({ kind: 'usage', ...u })
export const reportError = (err, ctx = {}) => post({ kind: 'error', message: err && err.message ? err.message : String(err), stack: err && err.stack, route: ctx.route })

/** Token counts from an OpenAI-compatible response body (Groq, OpenRouter, NVIDIA NIM, OpenAI, Mistral, DeepSeek, xAI...). */
export const usageFromChat = json => ({ tokensIn: json?.usage?.prompt_tokens, tokensOut: json?.usage?.completion_tokens, model: json?.model })

/**
 * Wrap one LLM call and report it. `call` returns a fetch Response (or an already-parsed JSON body).
 * The response is returned untouched, so existing code keeps working.
 *   const res = await trackChat('groq', 'llama-3.3-70b-versatile', 'GROQ_API_KEY', () => fetch(url, opts))
 */
export const trackChat = async (service, model, keyName, call) => {
  const t0 = Date.now()
  try {
    const res = await call()
    const isResponse = res && typeof res.clone === 'function'
    const body = isResponse ? await res.clone().json().catch(() => null) : res
    const u = usageFromChat(body)
    await reportUsage({ service, model: u.model ?? model, keyName, tokensIn: u.tokensIn, tokensOut: u.tokensOut, ok: isResponse ? res.ok : true, latencyMs: Date.now() - t0 })
    return res
  } catch (e) {
    await reportUsage({ service, model, keyName, ok: false, latencyMs: Date.now() - t0, error: e && e.message })
    throw e
  }
}

/** Body for the app's /api/health route. Pass { name: true | false | { ok, error } }. Returns { ok, checks } for Helm's deep check. */
export const healthBody = checks => ({ ok: Object.values(checks).every(v => (v && typeof v === 'object' ? v.ok !== false : v !== false)), checks })
export const healthResponse = checks => new Response(JSON.stringify(healthBody(checks)), { status: 200, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
