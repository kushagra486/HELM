import { NextResponse } from 'next/server'
import { requireOwner } from '@/lib/auth'
import { makeHub } from '@/lib/server'
import { mask } from '@/lib/vault'

export async function GET() {
  if (!(await requireOwner())) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  const { store } = makeHub()
  return NextResponse.json((await store.listAccounts()).map(a => ({ id: a.id, provider: a.provider, label: a.label, status: a.status, canWrite: a.canWrite })))
}
export async function POST(req: Request) {
  if (!(await requireOwner())) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  const b = await req.json()
  try { return NextResponse.json(await makeHub().hub.addAccount({ provider: b.provider, label: String(b.label).slice(0, 80), token: String(b.token), canWrite: !!b.canWrite })) }
  catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 400 }) }
}
void mask
