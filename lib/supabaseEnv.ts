type Env = Record<string, string | undefined>

// Literal reads so the bundler can inline the NEXT_PUBLIC_* values (also inside middleware).
const raw = (): Env => ({
  SUPABASE_URL: process.env.SUPABASE_URL,
  SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
})

const KEY_SHAPE = /^[A-Za-z0-9._-]{20,}$/ // JWT-style or sb_publishable_/sb_secret_ keys: no spaces, quotes or line breaks

/** A pasted key with a stray space, quote or line break makes every request fail before it is sent. Trim it, and reject what is still malformed. */
export const cleanKey = (v?: string): string | undefined => { const t = (v ?? '').trim(); return KEY_SHAPE.test(t) ? t : undefined }
export const cleanUrl = (v?: string): string | undefined => {
  const t = (v ?? '').trim()
  try { const u = new URL(t); return u.protocol === 'https:' || u.protocol === 'http:' ? t.replace(/\/+$/, '') : undefined } catch { return undefined }
}

export const supabaseUrl = (env: Env = raw()) => cleanUrl(env.SUPABASE_URL) ?? cleanUrl(env.NEXT_PUBLIC_SUPABASE_URL)
export const supabaseAnonKey = (env: Env = raw()) => cleanKey(env.SUPABASE_ANON_KEY) ?? cleanKey(env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
export const serviceRoleKey = (env: Env = raw()) => cleanKey(env.SUPABASE_SERVICE_ROLE_KEY)
