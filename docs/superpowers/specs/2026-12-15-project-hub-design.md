# Project Hub — Design

## Intent
One private dashboard to register every project, store its keys and service connections, and keep each app live — without touching or disturbing the running apps. Owner: single user.
Why: never discover an app has been down for days; never hunt for a key.

## Goals
- Project registry (URL, host, repo, notes, services used).
- **Multi-account connections**: many accounts per provider (GitHub, Cloudflare, Supabase, Vercel, Netlify, + generic "API key" provider for LLMs etc.). Each project links to the account it lives under.
- Auto-import: from a connected account, list its projects/repos/sites and add them in one click.
- Uptime monitoring from outside (HTTP checks every 1–5 min, 2–3 failures = down).
- Alerts (email first; Telegram optional).
- Optional per-project auto-recovery (redeploy / rollback via provider API), OFF by default.
- Encrypted key vault; secrets masked after saving (last 4 chars + copy button).
- Expiry warnings: domains, certs, key rotation notes.
- History: uptime per project, log of alerts and auto-fixes.

## Non-goals
Multi-user/teams, billing, editing apps' code, installing anything inside monitored apps.

## Anti-goals
Anything that changes a running app without an explicit per-project opt-in. Any secret readable in the UI, logs or API responses after save.

## Constraints
- Provider tokens should be read-only where the provider allows; write scopes only when auto-recovery is enabled for that account.
- Checks are outbound only.
- Single-owner login with 2-step verification.

## Approaches considered
1. **Next.js + Supabase + scheduled checker (chosen, my call)** — fast to build, hosted, cron via Supabase/Vercel cron; Postgres suits history. Trade-off: depends on two hosted services (so the hub itself needs its own external ping).
2. Self-hosted on a VPS (Node + SQLite + cron) — full control, but you maintain the server, which defeats "always live".
3. Fork an existing tool (Uptime Kuma + a vault) — monitoring free, but no multi-account provider sync and awkward vault.

## Data model (summary)
provider_accounts(provider, label, encrypted_token, scopes) → projects(name, url, host_account_id, repo_account_id, notes, autorecover) → checks(project, status, latency, at) / incidents / secrets(project, name, encrypted_value, service) / expiries.

## Security calls (mine)
Envelope encryption (AES-256-GCM); master key in host env, never in the database. Row-level security on; no secret ever returned by list endpoints; reveal requires re-auth.

## Left to the builder
Exact UI layout, check interval defaults, per-provider API endpoint details, alert templates.
