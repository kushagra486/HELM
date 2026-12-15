import { describe, it, expect } from 'vitest'
import { supabaseUrl, supabaseAnonKey, serviceRoleKey } from '@/lib/supabaseEnv'

const JWT = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRlc3QifQ.signaturevalue123456'
describe('supabase env cleaning', () => {
  it('trims whitespace and line breaks from keys and urls', () => {
    const env = { SUPABASE_URL: ' https://x.supabase.co/ \n', SUPABASE_ANON_KEY: `${JWT}\r\n`, SUPABASE_SERVICE_ROLE_KEY: `  ${JWT}  ` }
    expect(supabaseUrl(env)).toBe('https://x.supabase.co'); expect(supabaseAnonKey(env)).toBe(JWT); expect(serviceRoleKey(env)).toBe(JWT)
  })
  it('falls back to the NEXT_PUBLIC copy when the server value is damaged (quotes, spaces inside, wrong shape)', () => {
    expect(supabaseAnonKey({ SUPABASE_ANON_KEY: `"${JWT}"`, NEXT_PUBLIC_SUPABASE_ANON_KEY: JWT })).toBe(JWT)
    expect(supabaseAnonKey({ SUPABASE_ANON_KEY: 'abc def', NEXT_PUBLIC_SUPABASE_ANON_KEY: JWT })).toBe(JWT)
    expect(supabaseUrl({ SUPABASE_URL: 'not a url', NEXT_PUBLIC_SUPABASE_URL: 'https://y.supabase.co' })).toBe('https://y.supabase.co')
  })
  it('returns undefined when nothing usable exists', () => { expect(supabaseAnonKey({})).toBeUndefined(); expect(supabaseUrl({ SUPABASE_URL: 'ftp://x' })).toBeUndefined(); expect(serviceRoleKey({ SUPABASE_SERVICE_ROLE_KEY: 'bad key' })).toBeUndefined() })
})
