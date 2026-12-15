import { createHmac, timingSafeEqual } from 'node:crypto'
import { VaultError } from './vault'

const secret = () => { const k = process.env.HUB_MASTER_KEY; if (!k) throw new VaultError('HUB_MASTER_KEY missing'); return Buffer.from(k, 'base64') }
export const ingestToken = (projectId: string): string => createHmac('sha256', secret()).update(`ingest:${projectId}`).digest('hex').slice(0, 40)
export const verifyIngestToken = (projectId: string, token: string): boolean => {
  const a = Buffer.from(ingestToken(projectId)), b = Buffer.from(String(token ?? ''))
  return a.length === b.length && timingSafeEqual(a, b)
}

const s = (v: unknown, n: number) => (v == null ? undefined : String(v).slice(0, n))
const num = (v: unknown) => (Number.isFinite(+(v as number)) ? +(v as number) : undefined)
/** Whitelist per kind: anything else (api keys, auth headers, bodies) is dropped, never stored. */
export const sanitize = (p: any): { kind: 'usage' | 'error' | 'login'; data: Record<string, unknown> } => {
  switch (p?.kind) {
    case 'usage': return { kind: 'usage', data: { service: s(p.service, 40), model: s(p.model, 80), keyName: s(p.keyName, 80), tokensIn: num(p.tokensIn), tokensOut: num(p.tokensOut), costUsd: num(p.costUsd), latencyMs: num(p.latencyMs), ok: p.ok !== false, error: s(p.error, 200) } }
    case 'error': return { kind: 'error', data: { message: s(p.message, 500), stack: s(p.stack, 2000), route: s(p.route, 200), level: s(p.level, 20) } }
    case 'login': return { kind: 'login', data: { ok: p.ok !== false, ip: s(p.ip, 64), user: s(p.user, 120) } }
    default: throw new Error('Unknown event kind')
  }
}
