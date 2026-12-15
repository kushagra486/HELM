export type CheckStatus = 'up' | 'slow' | 'down'
export type Check = { status: CheckStatus; latencyMs?: number; httpCode?: number }

export const checkUrl = async (
  url: string,
  opts: { timeoutMs?: number; slowMs?: number } = {},
): Promise<Required<Pick<Check, 'status' | 'latencyMs'>> & { httpCode?: number }> => {
  const { timeoutMs = 10_000, slowMs = 3_000 } = opts
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), timeoutMs)
  const start = Date.now()
  try {
    const res = await fetch(url, { signal: ctl.signal, redirect: 'follow', headers: { 'user-agent': 'ProjectHub-Monitor/1.0' } })
    const latencyMs = Date.now() - start
    if (res.status >= 500) return { status: 'down', latencyMs, httpCode: res.status }
    return { status: latencyMs > slowMs ? 'slow' : 'up', latencyMs, httpCode: res.status }
  } catch {
    return { status: 'down', latencyMs: Date.now() - start }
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
