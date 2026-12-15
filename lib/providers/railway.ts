import { AuthError, type ProviderAdapter, type RemoteResource } from './types'
const URL = 'https://backboard.railway.com/graphql/v2'

const gql = async (token: string, query: string): Promise<any> => {
  const res = await fetch(URL, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'user-agent': 'Helm' }, body: JSON.stringify({ query }) })
  if (res.status === 401 || res.status === 403) throw new AuthError(`${res.status} from railway`)
  const j = await res.json().catch(() => ({}))
  if (j.errors?.length) {
    const m = String(j.errors[0].message ?? '')
    if (/not authorized|unauthorized|invalid token/i.test(m)) throw new AuthError(`401 ${m}`)
    throw new Error(`railway: ${m}`)
  }
  if (!res.ok) throw new Error(`${res.status} from railway`)
  return j.data
}

const PROJECTS = `{ projects { edges { node { id name environments { edges { node { serviceInstances { edges { node { serviceId serviceName domains { serviceDomains { domain } customDomains { domain } } } } } } } } } } } }`

export const railway: ProviderAdapter = {
  async verify(t) { try { const d = await gql(t, '{ me { name email } }'); return { ok: true, identity: d.me?.email ?? d.me?.name } } catch (e) { if (e instanceof AuthError) return { ok: false }; throw e } },
  /** One entry per service that has a public domain (custom domain preferred). Needs an account/workspace token, not a project token. */
  async listResources(t) {
    const d = await gql(t, PROJECTS); const out = new Map<string, RemoteResource>()
    for (const { node: p } of d.projects.edges) for (const { node: env } of p.environments.edges) for (const { node: si } of env.serviceInstances.edges) {
      const dom = si.domains?.customDomains?.[0]?.domain ?? si.domains?.serviceDomains?.[0]?.domain
      if (!dom) continue
      const id = `${p.id}:${si.serviceId}`; if (!out.has(id)) out.set(id, { externalId: id, name: `${p.name} / ${si.serviceName}`, url: `https://${dom}`, kind: 'site' })
    }
    return [...out.values()]
  },
}
