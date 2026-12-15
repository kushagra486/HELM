import { NextResponse } from 'next/server'
import { authClient, clientIp } from '@/lib/auth'
import { makeHub } from '@/lib/server'
import { isOwnerEmail } from '@/lib/owners'

export async function POST(req: Request) {
  const { email, password } = await req.json()
  const { hub } = makeHub()
  const allowed = isOwnerEmail(email) // checked first: a stranger's email never reaches Supabase
  const signedIn = allowed && !(await (await authClient()).auth.signInWithPassword({ email, password })).error
  const ok = allowed && signedIn
  // The reason is stored privately (never sent to the browser) so a failed setup can be diagnosed without revealing who is allowed in.
  // Logging must never be able to block a correct sign-in
  await hub.recordHubLogin({ ok, reason: ok ? 'ok' : allowed ? 'bad_credentials' : 'not_owner', ip: clientIp(req), ua: req.headers.get('user-agent') ?? undefined, email: typeof email === 'string' ? email.slice(0, 120) : undefined }).catch(() => undefined)
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'Invalid credentials' }, { status: 401 })
}
