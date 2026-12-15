import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { isOwnerEmail } from '@/lib/owners'
import { supabaseUrl, supabaseAnonKey } from '@/lib/supabaseEnv'

const PUBLIC = ['/login', '/api/login', '/api/ingest', '/api/cron', '/api/health']
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl
  if (PUBLIC.some(p => pathname === p || pathname.startsWith(p + '/'))) return NextResponse.next()
  let res = NextResponse.next({ request: req })
  const sb = createServerClient(supabaseUrl()!, supabaseAnonKey()!, {
    cookies: { getAll: () => req.cookies.getAll(), setAll: (l: { name: string; value: string; options?: any }[]) => { l.forEach(({ name, value }) => req.cookies.set(name, value)); res = NextResponse.next({ request: req }); l.forEach(({ name, value, options }) => res.cookies.set(name, value, options)) } },
  })
  const { data: { user } } = await sb.auth.getUser()
  const deny = (to: string) => (pathname.startsWith('/api/') ? NextResponse.json({ error: 'unauthorized' }, { status: 401 }) : NextResponse.redirect(new URL(to, req.url)))
  if (!user || !isOwnerEmail(user.email)) return deny('/login')
  const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel()
  if (aal?.currentLevel !== 'aal2' && pathname !== '/mfa') return deny('/mfa')
  return res
}
export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'] }
