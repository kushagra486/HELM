import { getJson, AuthError, type ProviderAdapter } from './types'
export const vercel: ProviderAdapter = {
  async verify(t) { try { const u = await getJson('https://api.vercel.com/v2/user', t); return { ok: true, identity: u.user?.username } } catch (e) { if (e instanceof AuthError) return { ok: false }; throw e } },
  async listResources(t) {
    const d = await getJson('https://api.vercel.com/v9/projects?limit=100', t)
    return d.projects.map((p: any) => ({ externalId: p.id, name: p.name, url: p.alias?.[0]?.domain ? `https://${p.alias[0].domain}` : `https://${p.name}.vercel.app`, kind: 'site' as const }))
  },
  async redeploy(t, ref) {
    // ref = project id; redeploy latest production deployment
    const d = await getJson(`https://api.vercel.com/v6/deployments?projectId=${ref}&target=production&limit=1`, t)
    const last = d.deployments?.[0]; if (!last) throw new Error('no deployment to redeploy')
    await getJson('https://api.vercel.com/v13/deployments?forceNew=1', t, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: last.name, deploymentId: last.uid, target: 'production' }) })
  },
}
