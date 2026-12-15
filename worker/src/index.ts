// Cloudflare Worker: calls Helm's check endpoint every 5 minutes (Cron Trigger).
// Free plan: 5 cron triggers, 10 ms CPU per run; time spent waiting on fetch() is not CPU time.
export type Env = { HELM_URL: string; CRON_SECRET: string }

export const tick = async (env: Env): Promise<void> => {
  if (!env.HELM_URL || !env.CRON_SECRET) throw new Error('Scheduler not configured: set HELM_URL and CRON_SECRET')
  const url = `${env.HELM_URL.replace(/\/+$/, '')}/api/cron/check`
  let status = 0
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } })
      if (res.ok) return
      status = res.status
      if (status === 401 || status === 403 || status === 404) break // a retry cannot fix a wrong secret or URL
    } catch { status = 0 }
  }
  throw new Error(`Helm check failed: HTTP ${status || 'no response'}`) // errors carry the status only, never the secret
}

export default { async scheduled(_e: unknown, env: Env) { await tick(env) } }
