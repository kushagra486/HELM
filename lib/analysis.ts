import type { EventKind } from './store'
export type Ev = { kind: EventKind; at: string; data: Record<string, any>; projectId?: string; secretId?: string }
type Chk = { status: string; latencyMs?: number; at: string }

const r1 = (n: number) => Math.round(n * 10) / 10
const r6 = (n: number) => Math.round(n * 1e6) / 1e6

export const fingerprint = (message: string): string =>
  String(message ?? '').replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '#').replace(/\d+/g, '#').trim().slice(0, 120)

export const groupErrors = (events: Ev[]) => {
  const m = new Map<string, { fingerprint: string; message: string; count: number; firstSeen: string; lastSeen: string; projectIds: Set<string>; apps: Set<string> }>()
  for (const e of events.filter(e => e.kind === 'error')) {
    const fp = fingerprint(e.data.message)
    const g = m.get(fp) ?? { fingerprint: fp, message: String(e.data.message ?? ''), count: 0, firstSeen: e.at, lastSeen: e.at, projectIds: new Set<string>(), apps: new Set<string>() }
    g.count++; if (e.at < g.firstSeen) g.firstSeen = e.at; if (e.at > g.lastSeen) g.lastSeen = e.at; if (e.projectId) g.projectIds.add(e.projectId); if (e.data.app) g.apps.add(String(e.data.app))
    m.set(fp, g)
  }
  return [...m.values()].map(g => ({ ...g, projectIds: [...g.projectIds], apps: [...g.apps] })).sort((a, b) => b.count - a.count)
}

const sumUsage = (rows: Ev[]) => rows.reduce((a, e) => ({ calls: a.calls + 1, tokensIn: a.tokensIn + (+e.data.tokensIn || 0), tokensOut: a.tokensOut + (+e.data.tokensOut || 0), costUsd: r6(a.costUsd + (+e.data.costUsd || 0)), errors: a.errors + (e.data.ok === false ? 1 : 0) }), { calls: 0, tokensIn: 0, tokensOut: 0, costUsd: 0, errors: 0 })

/** Totals over usage events (calls, tokens, cost, failed calls). */
export const totalUsage = (events: Ev[]) => { const t = sumUsage(events.filter(e => e.kind === 'usage')); return { ...t, tokens: t.tokensIn + t.tokensOut } }

export const usageByDay = (events: Ev[]) => {
  const days = new Map<string, Ev[]>()
  for (const e of events.filter(e => e.kind === 'usage')) { const d = e.at.slice(0, 10); days.set(d, [...(days.get(d) ?? []), e]) }
  return [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, rows]) => ({ day, ...sumUsage(rows) }))
}

export const usageBy = (events: Ev[], field: 'model' | 'service' | 'secretId' | 'projectId') => {
  const g = new Map<string, Ev[]>()
  for (const e of events.filter(e => e.kind === 'usage')) { const k = String(field === 'secretId' ? e.secretId : field === 'projectId' ? e.projectId : e.data[field]) ; g.set(k, [...(g.get(k) ?? []), e]) }
  return [...g.entries()].map(([key, rows]) => ({ key, ...sumUsage(rows) })).sort((a, b) => b.calls - a.calls)
}

export const loginSummary = (events: Ev[], now: Date) => {
  const logins = events.filter(e => e.kind === 'hub_login' || e.kind === 'login')
  const failed = logins.filter(e => e.data.ok === false)
  const byIp = new Map<string, number>(); for (const e of failed) byIp.set(e.data.ip ?? 'unknown', (byIp.get(e.data.ip ?? 'unknown') ?? 0) + 1)
  const first = new Map<string, string>(); for (const e of logins) { const ip = e.data.ip; if (ip && (!first.has(ip) || e.at < first.get(ip)!)) first.set(ip, e.at) }
  const cutoff = new Date(now.getTime() - 86_400_000).toISOString()
  return { total: logins.length, failed: failed.length, failedByIp: [...byIp.entries()].map(([ip, count]) => ({ ip, count })).sort((a, b) => b.count - a.count), newIps: [...first.entries()].filter(([, t]) => t >= cutoff).map(([ip]) => ip) }
}

export const uptimeStats = (checks: Chk[]) => {
  if (!checks.length) return { pct: null as number | null, checks: 0, avgLatency: null as number | null, p95Latency: null as number | null }
  const up = checks.filter(c => c.status !== 'down').length
  const lat = checks.map(c => c.latencyMs ?? 0).sort((a, b) => a - b)
  return { pct: r1((up / checks.length) * 100), checks: checks.length, avgLatency: Math.round(lat.reduce((a, b) => a + b, 0) / lat.length), p95Latency: lat[Math.min(lat.length - 1, Math.floor(lat.length * 0.95))] }
}

export const checksByHour = (checks: Chk[]) => {
  const h = new Map<string, Chk[]>()
  for (const c of checks) { const k = c.at.slice(0, 13) + ':00:00Z'; h.set(k, [...(h.get(k) ?? []), c]) }
  return [...h.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([hour, rows]) => ({ hour, up: rows.filter(r => r.status !== 'down').length, down: rows.filter(r => r.status === 'down').length, avgLatency: Math.round(rows.reduce((a, r) => a + (r.latencyMs ?? 0), 0) / rows.length) }))
}

/** Per-day counts split into ok/bad by a predicate (bad = failed login, error event, failed call...). */
export const countByDay = (events: Ev[], isBad: (e: Ev) => boolean = () => true) => {
  const m = new Map<string, { ok: number; bad: number }>()
  for (const e of events) { const d = e.at.slice(0, 10); const c = m.get(d) ?? { ok: 0, bad: 0 }; isBad(e) ? c.bad++ : c.ok++; m.set(d, c) }
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, c]) => ({ day, ...c }))
}
