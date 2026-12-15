import { NextResponse } from 'next/server'
import { makeHub } from '@/lib/server'
import { serviceClient } from '@/lib/store-supabase'
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const b = await req.json(); const patch: Record<string, unknown> = {}
  if (typeof b.autorecover === 'boolean') patch.autorecover = b.autorecover
  if (typeof b.url === 'string') patch.url = b.url
  if (typeof b.notes === 'string') patch.notes = b.notes
  if ('appId' in b) patch.app_id = b.appId || null
  const { error } = await serviceClient().from('projects').update(patch).eq('id', (await params).id)
  void makeHub
  return error ? NextResponse.json({ error: error.message }, { status: 400 }) : NextResponse.json({ ok: true })
}
