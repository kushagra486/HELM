import { configStatus } from '@/lib/config'
export const dynamic = 'force-dynamic'
// Public and safe: counts and yes/no only, so a broken setup can be spotted without exposing any value.
export const GET = () => Response.json({ ok: true, at: new Date().toISOString(), config: configStatus() })
