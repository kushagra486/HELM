import { getJson, AuthError, type ProviderAdapter } from './types'
const B = 'https://api.digitalocean.com/v2'
export const digitalocean: ProviderAdapter = {
  async verify(t) { try { const a = await getJson(`${B}/account`, t); return { ok: true, identity: a.account?.email } } catch (e) { if (e instanceof AuthError) return { ok: false }; throw e } },
  /** App Platform apps that have a live URL. */
  async listResources(t) {
    const d = await getJson(`${B}/apps?per_page=100`, t)
    return (d.apps ?? []).filter((a: any) => a.live_url).map((a: any) => ({ externalId: a.id, name: a.spec?.name ?? a.id, url: a.live_url, kind: 'site' as const }))
  },
}
