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
  try {
    const { hub } = makeHub()
    const account = await hub.addAccount({ provider: b.provider, label: String(b.label).slice(0, 80), token: String(b.token), canWrite: !!b.canWrite })
    // Link once, projects appear: import straight away (a failure here doesn't undo the link)
    const imported = await hub.importFromAccount(account.id).catch((e: Error) => ({ added: 0, total: 0, error: e.message }))
    return NextResponse.json({ ...account, imported })
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 400 }) }
}
void mask
