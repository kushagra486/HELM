import { NextResponse } from 'next/server'
import { requireOwner } from '@/lib/auth'
import { makeHub } from '@/lib/server'
import { serviceClient } from '@/lib/store-supabase'
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireOwner())) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  const b = await req.json(); const patch: Record<string, unknown> = {}
  if (typeof b.autorecover === 'boolean') patch.autorecover = b.autorecover
  if (typeof b.url === 'string') patch.url = b.url
  if (typeof b.notes === 'string') patch.notes = b.notes
  const { error } = await serviceClient().from('projects').update(patch).eq('id', (await params).id)
  void makeHub
  return error ? NextResponse.json({ error: error.message }, { status: 400 }) : NextResponse.json({ ok: true })
}
