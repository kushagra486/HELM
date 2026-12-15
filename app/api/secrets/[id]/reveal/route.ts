import { NextResponse } from 'next/server'
import { requireOwner, verifyPassword, clientIp } from '@/lib/auth'
import { makeHub } from '@/lib/server'
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireOwner()
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  const { password } = await req.json(); const { hub } = makeHub()
  const ok = await verifyPassword(user.email!, String(password ?? ''))
  if (!ok) { await hub.recordHubLogin({ ok: false, reason: 'reauth', ip: clientIp(req), ua: 're-auth for secret reveal', email: user.email! }); return NextResponse.json({ error: 'Wrong password' }, { status: 403 }) }
  return NextResponse.json({ value: await hub.revealSecret((await params).id, new Date()) }, { headers: { 'cache-control': 'no-store' } })
}
