import { NextResponse } from 'next/server'
import { makeHub } from '@/lib/server'
import { serviceClient } from '@/lib/store-supabase'
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const b = await req.json(); const patch: Record<string, unknown> = {}
  if (typeof b.autorecover === 'boolean') patch.autorecover = b.autorecover
  if (typeof b.url === 'string') patch.url = b.url
  if (typeof b.notes === 'string') patch.notes = b.notes
  if ('appId' in b) patch.app_id = b.appId || null
  const { hub } = makeHub()
  if ('healthUrl' in b || 'bypassSecret' in b) {
    if (b.healthUrl) { try { if (new URL(b.healthUrl).protocol !== 'https:') throw 0 } catch { return NextResponse.json({ error: 'The health address must be a full https:// address' }, { status: 400 }) } }
    await hub.setHealth((await params).id, { ...('healthUrl' in b ? { healthUrl: String(b.healthUrl ?? '') } : {}), ...('bypassSecret' in b ? { bypassSecret: String(b.bypassSecret ?? '') } : {}) })
  }
  if (!Object.keys(patch).length) return NextResponse.json({ ok: true })
  const { error } = await serviceClient().from('projects').update(patch).eq('id', (await params).id)
  return error ? NextResponse.json({ error: error.message }, { status: 400 }) : NextResponse.json({ ok: true })
}
