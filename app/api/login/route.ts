import { NextResponse } from 'next/server'
import { authClient, clientIp } from '@/lib/auth'
import { makeHub } from '@/lib/server'

export async function POST(req: Request) {
  const { email, password } = await req.json()
  const { hub } = makeHub()
  const owner = process.env.OWNER_EMAIL?.toLowerCase()
  const ok = !!owner && email?.toLowerCase() === owner && !(await (await authClient()).auth.signInWithPassword({ email, password })).error
  await hub.recordHubLogin({ ok, ip: clientIp(req), ua: req.headers.get('user-agent') ?? undefined, email: typeof email === 'string' ? email.slice(0, 120) : undefined })
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'Invalid credentials' }, { status: 401 })
}
