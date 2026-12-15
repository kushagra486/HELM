import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { isOwnerEmail } from './owners'
import { supabaseUrl, supabaseAnonKey } from './supabaseEnv'

export const authClient = async () => {
  const jar = await cookies()
  return createServerClient(supabaseUrl()!, supabaseAnonKey()!, {
    cookies: { getAll: () => jar.getAll(), setAll: (l: { name: string; value: string; options?: any }[]) => { try { l.forEach(({ name, value, options }) => jar.set(name, value, options)) } catch { /* called from a server component */ } } },
  })
}
/** Owner = an allowed email (OWNER_EMAIL / OWNER_EMAIL_1..3) AND a completed MFA (aal2) session. */
export const requireOwner = async () => {
  const sb = await authClient()
  const { data: { user } } = await sb.auth.getUser()
  if (!user || !isOwnerEmail(user.email)) return null
  const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel()
  return aal?.currentLevel === 'aal2' ? user : null
}
/** Re-check the password without touching the session cookies (used before revealing a secret). */
export const verifyPassword = async (email: string, password: string) => {
  const c = createClient(supabaseUrl()!, supabaseAnonKey()!, { auth: { persistSession: false } })
  return !(await c.auth.signInWithPassword({ email, password })).error
}
export const clientIp = (req: Request) => req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
