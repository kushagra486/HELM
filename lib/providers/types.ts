export type Provider = 'github' | 'railway' | 'render' | 'heroku' | 'digitalocean' | 'huggingface' | 'cloudflare' | 'supabase' | 'vercel' | 'netlify' | 'apikey'
export type RemoteResource = { externalId: string; name: string; url?: string; kind: 'site' | 'repo' | 'db' | 'worker' }
export interface ProviderAdapter {
  verify(token: string): Promise<{ ok: boolean; identity?: string }>
  listResources(token: string): Promise<RemoteResource[]>
  redeploy?(token: string, ref: string): Promise<void>
}
export class AuthError extends Error {}

export const getJson = async (url: string, token: string, init: RequestInit = {}) => {
  const res = await fetch(url, { ...init, headers: { authorization: `Bearer ${token}`, accept: 'application/json', 'user-agent': 'Helm', ...(init.headers ?? {}) } })
  if (res.status === 401 || res.status === 403) throw new AuthError(`${res.status} from ${new URL(url).host}`)
  if (!res.ok) throw new Error(`${res.status} from ${new URL(url).host}`)
  return res.json() as Promise<any>
}
