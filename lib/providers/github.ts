import { getJson, AuthError, type ProviderAdapter } from './types'
export const github: ProviderAdapter = {
  async verify(t) { try { const u = await getJson('https://api.github.com/user', t); return { ok: true, identity: u.login } } catch (e) { if (e instanceof AuthError) return { ok: false }; throw e } },
  async listResources(t) {
    const repos = await getJson('https://api.github.com/user/repos?per_page=100&sort=pushed', t)
    return repos.map((r: any) => ({ externalId: String(r.id), name: r.full_name, url: r.homepage || undefined, kind: 'repo' as const }))
  },
}
