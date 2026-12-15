import { NextResponse } from 'next/server'
import { makeHub } from '@/lib/server'
import { isCronAuthorized } from '@/lib/cronauth'
export const maxDuration = 60
export async function GET(req: Request) {
  if (!isCronAuthorized(req.headers.get('authorization'), process.env.CRON_SECRET)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  const { hub } = makeHub(); const now = new Date(); const first5 = now.getUTCMinutes() < 5
  await hub.runChecks()
  if (first5) { await hub.checkKeys(); await hub.checkExpiries() }     // hourly
  const synced = first5 && now.getUTCHours() % 6 === 0 ? await hub.syncAll() : null // every 6h: pick up new projects on linked accounts
  const backup = first5 && now.getUTCHours() === 1 ? await hub.runBackup() : null // daily at 01:00 UTC
  const pruned = first5 && now.getUTCHours() === 2 ? await hub.runPrune().catch(() => null) : null // daily at 02:00 UTC
  const watched = now.getUTCMinutes() % 15 < 5 ? await hub.runWatchers().catch(() => null) : null // every 15 min: deployments, workflow runs, project status
  const analysed = first5 && now.getUTCHours() === 0 ? await hub.runAnalysis() : null // daily
  return NextResponse.json({ ok: true, ranKeyChecks: first5, analysed: !!analysed, synced, backup, pruned })
}
