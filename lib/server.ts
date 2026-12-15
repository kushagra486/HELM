import { Hub, DEFAULT_BUDGET } from './hub'
import { SupabaseStore, serviceClient } from './store-supabase'
import { getAdapter } from './providers'
import { checkUrl } from './checker'
import { sendAlert } from './alerts'
import { createStorageFromEnv } from './storage'
export const makeHub = () => { const store = new SupabaseStore(serviceClient()); return { store, hub: new Hub({ store, getAdapter, sendAlert, check: (u, o) => checkUrl(u, o), storage: createStorageFromEnv(), storageBudget: { warnBytes: Number(process.env.S3_BUDGET_WARN_BYTES) || DEFAULT_BUDGET.warnBytes, maxBytes: Number(process.env.S3_BUDGET_MAX_BYTES) || DEFAULT_BUDGET.maxBytes } }) } }
