import { getJson, AuthError, type ProviderAdapter } from './types'
const B = 'https://api.supabase.com/v1'
export const supabase: ProviderAdapter = {
  async verify(t) { try { await getJson(`${B}/projects`, t); return { ok: true } } catch (e) { if (e instanceof AuthError) return { ok: false }; throw e } },
  async listResources(t) {
    const p = await getJson(`${B}/projects`, t)
    return p.map((x: any) => ({ externalId: x.id, name: x.name, url: `https://${x.id}.supabase.co`, kind: 'db' as const }))
  },
}
