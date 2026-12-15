import { getJson, AuthError, type ProviderAdapter } from './types'
export const netlify: ProviderAdapter = {
  async verify(t) { try { const u = await getJson('https://api.netlify.com/api/v1/user', t); return { ok: true, identity: u.email } } catch (e) { if (e instanceof AuthError) return { ok: false }; throw e } },
  async listResources(t) {
    const s = await getJson('https://api.netlify.com/api/v1/sites?per_page=100', t)
    return s.map((x: any) => ({ externalId: x.id, name: x.name, url: x.ssl_url || x.url, kind: 'site' as const }))
  },
  async redeploy(t, ref) { await getJson(`https://api.netlify.com/api/v1/sites/${ref}/builds`, t, { method: 'POST' }) },
}
