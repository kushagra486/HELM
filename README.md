# ⎈ Helm

Private dashboard that registers all your projects across many provider accounts, vaults their keys, keeps them monitored, and reports usage, errors and logins. Deployed by GitHub Actions.

## Repo layout
| Part | Path | What lives here |
|---|---|---|
| Dashboard screen | `features/dashboard/` | project cards, status strips, add project |
| Project screen | `features/projects/` | uptime graphs, incidents, key vault, auto-redeploy toggle, ingest snippet |
| Accounts screen | `features/accounts/` | many accounts per provider (Vercel, Netlify, Railway, Render, Heroku, DigitalOcean, Cloudflare incl. Pages + Workers, Hugging Face, Supabase, GitHub), service catalog, daily backups to any S3-compatible bucket; auto-import on link and a 6-hourly auto-sync |
| Insights screen | `features/insights/` | key status, LLM usage, errors, login analysis, analysis history |
| Auth | `features/auth/`, `middleware.ts`, `lib/auth.ts` | sign-in + two-step verification |
| Routes (thin) | `app/` | each `page.tsx` just points at its feature; `app/api/*` are the HTTP endpoints |
| Core logic (tested) | `lib/` | `hub.ts` orchestration, `vault.ts`, `checker.ts`, `analysis.ts`, `keys.ts`, `ingest.ts`, `providers/*` |
| Data | `supabase/migrations/` | schema (idempotent) |
| Scheduler | `worker/` | Cloudflare Worker cron: calls the check endpoint every 5 min (`helm-scheduler.js` is pasted into the dashboard, see docs/DEPLOY.md) |
| Shared UI | `components/charts.tsx` | dependency-free SVG charts |
| CI/CD | `.github/workflows/` | `ci.yml`, `deploy.yml` (CI then Vercel), 1 GitHub secret (`VERCEL_TOKEN`) |
| Docs | `docs/` | design, plan, `DEPLOY.md` |

## Develop
`npm ci && npm test && npm run dev` (needs the env vars in `docs/DEPLOY.md`).
