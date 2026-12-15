import { describe, it, expect } from 'vitest'
import { configStatus } from '@/lib/config'

const good = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'a', NEXT_PUBLIC_SUPABASE_URL: 'https://x.supabase.co', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'a', SUPABASE_SERVICE_ROLE_KEY: 's', HUB_MASTER_KEY: 'Xk9#mQ2vLp7$wZr4Tn8!bYc3Hd6@Jf5G-aB', CRON_SECRET: 'a-long-random-cron-secret-0123', OWNER_EMAIL_1: 'a@x.com', OWNER_EMAIL_2: 'b@x.com' }
describe('configStatus', () => {
  it('reports counts and booleans only, never values', () => {
    const s = configStatus(good); expect(s).toMatchObject({ owners: 2, masterKey: true, cronSecret: true, serviceRole: true, supabase: true, storage: false })
    expect(JSON.stringify(s)).not.toContain('a@x.com'); expect(JSON.stringify(s)).not.toContain('Xk9')
  })
  it('flags missing or weak settings', () => {
    expect(configStatus({})).toMatchObject({ owners: 0, masterKey: false, cronSecret: false, serviceRole: false, supabase: false })
    expect(configStatus({ ...good, HUB_MASTER_KEY: 'short' }).masterKey).toBe(false); expect(configStatus({ ...good, CRON_SECRET: 'short' }).cronSecret).toBe(false)
  })
  it('reports whether the Supabase key values are well-formed (yes/no only)', () => {
    const jwt = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSJ9.signaturevalue123456'
    expect(configStatus({ ...good, SUPABASE_ANON_KEY: jwt, SUPABASE_SERVICE_ROLE_KEY: jwt })).toMatchObject({ anonKeyWellFormed: true, serviceKeyWellFormed: true })
    expect(configStatus({ ...good, SUPABASE_ANON_KEY: `"${jwt}"`, SUPABASE_SERVICE_ROLE_KEY: 'a b' })).toMatchObject({ anonKeyWellFormed: false, serviceKeyWellFormed: false })
  })
  it('storage is true only when all four S3 values are set', () => {
    expect(configStatus({ ...good, S3_ENDPOINT: 'e', S3_BUCKET: 'b', S3_ACCESS_KEY_ID: 'k', S3_SECRET_ACCESS_KEY: 's' }).storage).toBe(true); expect(configStatus({ ...good, S3_ENDPOINT: 'e', S3_BUCKET: 'b' }).storage).toBe(false)
  })
})
