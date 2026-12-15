import { getJson, AuthError, type ProviderAdapter } from './types'
const B = 'https://api.render.com/v1'
export const render: ProviderAdapter = {
  async verify(t) { try { await getJson(`${B}/owners?limit=1`, t); return { ok: true } } catch (e) { if (e instanceof AuthError) return { ok: false }; throw e } },
  /** Services with a public URL (web services, static sites). Background workers and cron jobs have none, so they are skipped. First 100 services. */
  async listResources(t) {
    const rows = await getJson(`${B}/services?limit=100`, t)
    return rows.filter((r: any) => r.service?.serviceDetails?.url).map((r: any) => ({ externalId: r.service.id, name: r.service.name, url: r.service.serviceDetails.url, kind: 'site' as const }))
  },
}
