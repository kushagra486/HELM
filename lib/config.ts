import { masterKey } from './vault'
import { cleanKey } from './supabaseEnv'

type Env = Record<string, string | undefined>

/** Safe setup check: counts and yes/no only. Never returns a value, an email or a key. */
export const configStatus = (env: Env = process.env) => {
  const withEnv = <T,>(fn: () => T): T | false => { const old = process.env.HUB_MASTER_KEY; process.env.HUB_MASTER_KEY = env.HUB_MASTER_KEY; try { return fn() } catch { return false } finally { if (old === undefined) delete process.env.HUB_MASTER_KEY; else process.env.HUB_MASTER_KEY = old } }
  return {
    masterKey: withEnv(() => masterKey().length === 32) === true,
    cronSecret: (env.CRON_SECRET ?? '').length >= 16,
    serviceRole: !!env.SUPABASE_SERVICE_ROLE_KEY,
    serviceKeyWellFormed: !!cleanKey(env.SUPABASE_SERVICE_ROLE_KEY),
    supabase: !!env.SUPABASE_URL,
    reporting: (env.HELM_INGEST_KEY ?? '').length >= 16,
    storage: !!(env.S3_ENDPOINT && env.S3_BUCKET && env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY),
  }
}
