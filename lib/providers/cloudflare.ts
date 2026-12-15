import { getJson, AuthError, type ProviderAdapter, type RemoteResource } from './types'
const B = 'https://api.cloudflare.com/client/v4'

const zones = async (t: string): Promise<RemoteResource[]> =>
  (await getJson(`${B}/zones?per_page=50`, t)).result.map((x: any) => ({ externalId: x.id, name: x.name, url: `https://${x.name}`, kind: 'site' as const }))

const pages = async (t: string, accountId: string): Promise<RemoteResource[]> =>
  (await getJson(`${B}/accounts/${accountId}/pages/projects`, t)).result.map((p: any) => {
    const custom = (p.domains as string[] | undefined)?.find(d => !d.endsWith('.pages.dev'))
    return { externalId: `pages:${accountId}:${p.name}`, name: `${p.name} (Pages)`, url: `https://${custom ?? p.subdomain ?? `${p.name}.pages.dev`}`, kind: 'site' as const }
  })

const workers = async (t: string, accountId: string): Promise<RemoteResource[]> => {
  const [scripts, sub] = await Promise.all([getJson(`${B}/accounts/${accountId}/workers/scripts`, t), getJson(`${B}/accounts/${accountId}/workers/subdomain`, t).catch(() => null)])
  const sd = sub?.result?.subdomain as string | undefined
  return scripts.result.map((w: any) => ({ externalId: `worker:${accountId}:${w.id}`, name: `${w.id} (Worker)`, url: sd ? `https://${w.id}.${sd}.workers.dev` : undefined, kind: 'worker' as const }))
}

export const cloudflare: ProviderAdapter = {
  async verify(t) { try { const u = await getJson(`${B}/user/tokens/verify`, t); return { ok: u.success === true, identity: u.result?.id } } catch (e) { if (e instanceof AuthError) return { ok: false }; throw e } },
  /** Zones + Pages + Workers. A token lacking one scope still returns the others; only if every source fails does it throw. */
  async listResources(t) {
    const accounts: string[] = await getJson(`${B}/accounts?per_page=50`, t).then(r => r.result.map((a: any) => a.id)).catch(() => [])
    const jobs = [zones(t), ...accounts.flatMap(a => [pages(t, a), workers(t, a)])]
    const settled = await Promise.allSettled(jobs)
    const ok = settled.filter((s): s is PromiseFulfilledResult<RemoteResource[]> => s.status === 'fulfilled')
    if (!ok.length) throw (settled.find(s => s.status === 'rejected') as PromiseRejectedResult).reason
    return ok.flatMap(s => s.value)
  },
}
