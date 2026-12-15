import { getJson, AuthError, type ProviderAdapter } from './types'
const B = 'https://api.cloudflare.com/client/v4'
export const cloudflare: ProviderAdapter = {
  async verify(t) { try { const u = await getJson(`${B}/user/tokens/verify`, t); return { ok: u.success === true, identity: u.result?.id } } catch (e) { if (e instanceof AuthError) return { ok: false }; throw e } },
  async listResources(t) {
    const z = await getJson(`${B}/zones?per_page=50`, t)
    return z.result.map((x: any) => ({ externalId: x.id, name: x.name, url: `https://${x.name}`, kind: 'site' as const }))
  },
}
