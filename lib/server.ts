import { Hub } from './hub'
import { SupabaseStore, serviceClient } from './store-supabase'
import { getAdapter } from './providers'
import { checkUrl } from './checker'
import { sendAlert } from './alerts'
import { createStorageFromEnv } from './storage'
export const makeHub = () => { const store = new SupabaseStore(serviceClient()); return { store, hub: new Hub({ store, getAdapter, sendAlert, check: u => checkUrl(u), storage: createStorageFromEnv() }) } }
