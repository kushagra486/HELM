import type { Provider, ProviderAdapter } from './types'
import { github } from './github'; import { vercel } from './vercel'; import { netlify } from './netlify'
import { cloudflare } from './cloudflare'; import { render } from './render'; import { heroku } from './heroku'; import { digitalocean } from './digitalocean'; import { huggingface } from './huggingface'; import { railway } from './railway'; import { supabase } from './supabase'
const none: ProviderAdapter = { verify: async () => ({ ok: true }), listResources: async () => [] }
const map: Record<Provider, ProviderAdapter> = { github, railway, render, heroku, digitalocean, huggingface, vercel, netlify, cloudflare, supabase, apikey: none }
export const getAdapter = (p: Provider): ProviderAdapter => map[p]
export * from './types'
