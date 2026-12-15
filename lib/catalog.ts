import type { Provider } from './providers/types'

export type CatalogEntry = { provider?: Provider; name: string; imports: string; where: string; note?: string }

/** Services that link with one token and import automatically. */
export const CATALOG: (CatalogEntry & { provider: Provider })[] = [
  { provider: 'vercel', name: 'Vercel', imports: 'Projects + live URLs', where: 'Account Settings → Tokens', note: 'Can also auto-redeploy (token must allow it).' },
  { provider: 'netlify', name: 'Netlify', imports: 'Sites + live URLs', where: 'User settings → Applications → Personal access tokens', note: 'Can also auto-redeploy.' },
  { provider: 'railway', name: 'Railway', imports: 'Services with a public domain', where: 'Account settings → Tokens (account or workspace token)' },
  { provider: 'render', name: 'Render', imports: 'Web services + static sites', where: 'Account settings → API Keys' },
  { provider: 'heroku', name: 'Heroku', imports: 'Apps + URLs', where: 'Account settings → API Key (or `heroku authorizations:create`)' },
  { provider: 'digitalocean', name: 'DigitalOcean', imports: 'App Platform apps with a live URL', where: 'API → Tokens (read scope)' },
  { provider: 'cloudflare', name: 'Cloudflare', imports: 'Domains, Pages projects, Workers', where: 'My Profile → API Tokens (Zone, Pages, Workers: read)' },
  { provider: 'huggingface', name: 'Hugging Face', imports: 'Your Spaces', where: 'Settings → Access Tokens (read)', note: 'Free Spaces sleep when idle; a check may wake one.' },
  { provider: 'supabase', name: 'Supabase', imports: 'Projects (monitored via their API address)', where: 'Account → Access Tokens' },
  { provider: 'github', name: 'GitHub', imports: 'Repositories (+ homepage URL if set)', where: 'Settings → Developer settings → Tokens (read-only)' },
]

/** No connector yet: add by name + URL (still monitored), or ask for a connector. */
export const MANUAL_ONLY = ['Fly.io', 'Neon', 'Firebase / Google Cloud', 'AWS', 'Azure', 'Deno Deploy', 'Upstash', 'Sentry', 'Koyeb', 'Replit']

/** LLM / API key services whose keys get an automatic, free, read-only status check. */
export const KEY_SERVICES = ['openai', 'anthropic', 'gemini', 'openrouter', 'groq', 'mistral', 'together', 'deepseek', 'xai', 'huggingface', 'github']
