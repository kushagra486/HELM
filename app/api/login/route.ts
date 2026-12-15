import { NextResponse } from 'next/server'
import { authClient, clientIp } from '@/lib/auth'
import { makeHub } from '@/lib/server'
import { isOwnerEmail } from '@/lib/owners'

export async function POST(req: Request) {
  const { email, password } = await req.json()
  const { hub } = makeHub()
  const allowed = isOwnerEmail(email) // checked first: a stranger's email never reaches Supabase
  const result = allowed ? await (await authClient()).auth.signInWithPassword({ email, password }) : undefined
  const ok = !!result && !result.error
  // Auth error name/status/message only (never the password) so a setup problem is distinguishable from a wrong password
  const detail = result?.error ? `${result.error.name}${result.error.status ? ` ${result.error.status}` : ''}: ${result.error.message}`.slice(0, 200) : undefined
  // The reason is stored privately (never sent to the browser) so a failed setup can be diagnosed without revealing who is allowed in.
  // Logging must never be able to block a correct sign-in
  await hub.recordHubLogin({ ok, reason: ok ? 'ok' : allowed ? 'bad_credentials' : 'not_owner', detail, ip: clientIp(req), ua: req.headers.get('user-agent') ?? undefined, email: typeof email === 'string' ? email.slice(0, 120) : undefined }).catch(() => undefined)
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'Invalid credentials' }, { status: 401 })
}
