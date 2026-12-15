import { getJson, AuthError, type ProviderAdapter } from './types'
const B = 'https://huggingface.co/api'
const spaceUrl = (id: string) => `https://${id.replace('/', '-').replace(/[_.]/g, '-').toLowerCase()}.hf.space`
export const huggingface: ProviderAdapter = {
  async verify(t) { try { const u = await getJson(`${B}/whoami-v2`, t); return { ok: true, identity: u.name } } catch (e) { if (e instanceof AuthError) return { ok: false }; throw e } },
  /** Spaces owned by the token's user. Free Spaces sleep when idle, so a check may wake one. */
  async listResources(t) {
    const me = await getJson(`${B}/whoami-v2`, t)
    const spaces = await getJson(`${B}/spaces?author=${encodeURIComponent(me.name)}&limit=100`, t)
    return spaces.map((s: any) => ({ externalId: s.id, name: String(s.id).split('/').pop()!, url: spaceUrl(s.id), kind: 'site' as const }))
  },
}
