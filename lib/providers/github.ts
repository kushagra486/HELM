import { getJson, AuthError, type ProviderAdapter } from './types'
export const github: ProviderAdapter = {
  /** Latest workflow run of each repo pushed in the last 48 hours (at most 30 repos, so a poll stays cheap). */
  async watch(t) {
    const repos = (await getJson('https://api.github.com/user/repos?per_page=100&sort=pushed', t)).filter((r: any) => r.pushed_at && Date.now() - new Date(r.pushed_at).getTime() < 48 * 3_600_000).slice(0, 30)
    const out: any[] = []
    for (const r of repos) {
      try {
        const run = (await getJson(`https://api.github.com/repos/${r.full_name}/actions/runs?per_page=1`, t)).workflow_runs?.[0]
        if (!run || !run.conclusion) continue // none yet, or still running
        out.push({ kind: 'ci' as const, key: `${r.full_name}:${run.id}`, project: r.full_name, state: String(run.conclusion), ok: !['failure', 'timed_out'].includes(run.conclusion), detail: `${run.name ?? 'workflow'}: ${String(run.head_commit?.message ?? '').split('\n')[0].slice(0, 120)}`, at: String(run.created_at ?? new Date().toISOString()), url: run.html_url })
      } catch { /* actions disabled or no access for this repo */ }
    }
    return out
  },
  async verify(t) { try { const u = await getJson('https://api.github.com/user', t); return { ok: true, identity: u.login } } catch (e) { if (e instanceof AuthError) return { ok: false }; throw e } },
  async listResources(t) {
    const repos = await getJson('https://api.github.com/user/repos?per_page=100&sort=pushed', t)
    return repos.map((r: any) => ({ externalId: String(r.id), name: r.full_name, url: r.homepage || undefined, kind: 'repo' as const }))
  },
}
