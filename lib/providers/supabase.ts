import { getJson, AuthError, type ProviderAdapter } from './types'
const B = 'https://api.supabase.com/v1'
export const supabase: ProviderAdapter = {
  async watch(t) {
    const now = new Date().toISOString()
    return (await getJson(`${B}/projects`, t)).map((x: any) => ({ kind: 'status' as const, key: `${x.id}:${x.status}`, project: String(x.name), state: String(x.status), ok: x.status === 'ACTIVE_HEALTHY', detail: x.status === 'INACTIVE' ? 'paused' : String(x.status).toLowerCase().replace(/_/g, ' '), at: now }))
  },
  async verify(t) { try { await getJson(`${B}/projects`, t); return { ok: true } } catch (e) { if (e instanceof AuthError) return { ok: false }; throw e } },
  async listResources(t) {
    const p = await getJson(`${B}/projects`, t)
    return p.map((x: any) => ({ externalId: x.id, name: x.name, url: `https://${x.id}.supabase.co`, kind: 'db' as const }))
  },
}
