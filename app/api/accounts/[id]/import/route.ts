import { NextResponse } from 'next/server'
import { requireOwner } from '@/lib/auth'
import { makeHub } from '@/lib/server'
export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireOwner())) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  try { return NextResponse.json(await makeHub().hub.importFromAccount((await params).id)) }
  catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 400 }) }
}
