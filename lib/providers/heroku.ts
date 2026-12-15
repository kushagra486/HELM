import { getJson, AuthError, type ProviderAdapter } from './types'
const H = { accept: 'application/vnd.heroku+json; version=3' }
export const heroku: ProviderAdapter = {
  async verify(t) { try { const a = await getJson('https://api.heroku.com/account', t, { headers: H }); return { ok: true, identity: a.email } } catch (e) { if (e instanceof AuthError) return { ok: false }; throw e } },
  async listResources(t) {
    const apps = await getJson('https://api.heroku.com/apps', t, { headers: H })
    return apps.map((a: any) => ({ externalId: a.id, name: a.name, url: a.web_url ? String(a.web_url).replace(/\/$/, '') : undefined, kind: 'site' as const }))
  },
}
