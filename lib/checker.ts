export type CheckStatus = 'up' | 'slow' | 'down'
export type Check = { status: CheckStatus; latencyMs?: number; httpCode?: number }

export type CheckResult = { status: CheckStatus; latencyMs: number; httpCode?: number; detail?: string }

const failingChecks = (checks: unknown): string[] => {
  if (!checks || typeof checks !== 'object') return []
  return Object.entries(checks as Record<string, unknown>).flatMap(([name, v]) => {
    if (v === false) return [name]
    if (v && typeof v === 'object' && (v as { ok?: unknown }).ok === false) { const err = (v as { error?: unknown }).error; return [err ? `${name} (${String(err).slice(0, 60)})` : name] }
    return []
  })
}

/** Normal mode: is the address reachable. Deep mode: the address is an app's /api/health endpoint returning { ok, checks }, so "up" means its dependencies work too. */
export const checkUrl = async (
  url: string,
  opts: { timeoutMs?: number; slowMs?: number; headers?: Record<string, string>; deep?: boolean } = {},
): Promise<CheckResult> => {
  const { timeoutMs = 10_000, slowMs = 3_000, deep = false } = opts
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), timeoutMs)
  const start = Date.now()
  try {
    const res = await fetch(url, { signal: ctl.signal, redirect: 'follow', headers: { 'user-agent': 'Helm-Monitor/1.0', ...(opts.headers ?? {}) } })
    const latencyMs = Date.now() - start
    const out = (status: CheckStatus, detail?: string): CheckResult => ({ status, latencyMs, httpCode: res.status, ...(detail ? { detail } : {}) })
    if (res.status >= 500) return out('down', deep ? `HTTP ${res.status}` : undefined)
    if (deep) {
      if (res.status === 401 || res.status === 403) return out('down', 'Blocked (Vercel login wall or wrong bypass secret)')
      if (res.status === 404) return out('down', 'Health endpoint not found (404)')
      let body: any
      try { body = await res.json() } catch { return out('down', 'Health endpoint did not return JSON') }
      const failing = failingChecks(body?.checks)
      if (failing.length) return out('down', `Failing: ${failing.join(', ')}`)
      if (body?.ok === false) return out('down', 'Health endpoint reported ok:false')
    }
    return out(latencyMs > slowMs ? 'slow' : 'up')
  } catch {
    return { status: 'down', latencyMs: Date.now() - start, ...(deep ? { detail: 'No response' } : {}) }
  } finally {
    clearTimeout(timer)
  }
}

/** recent: oldest -> newest. */
export const evaluateIncident = (recent: Check[], incidentOpen: boolean): 'open' | 'resolve' | 'none' => {
  const last = recent[recent.length - 1]
  if (incidentOpen) return last && last.status !== 'down' ? 'resolve' : 'none'
  const tail = recent.slice(-3)
  return tail.length === 3 && tail.every(x => x.status === 'down') ? 'open' : 'none'
}
