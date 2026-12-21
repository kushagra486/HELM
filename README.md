<div align="center">

<img src="docs/assets/banner.png" alt="HELM — Mission control for every project you ship" width="100%">

<br>

**One dashboard for every project, every account, every key.**<br>
Keep all your apps live, see what they cost, and find out what broke before your users do.

<br>

[![CI](https://github.com/kushagra486/HELM/actions/workflows/ci.yml/badge.svg)](https://github.com/kushagra486/HELM/actions/workflows/ci.yml)
[![Deploy](https://github.com/kushagra486/HELM/actions/workflows/deploy.yml/badge.svg)](https://github.com/kushagra486/HELM/actions/workflows/deploy.yml)
![Next.js 15](https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres-3ECF8E?logo=supabase&logoColor=white)
![Cloudflare](https://img.shields.io/badge/Cloudflare-Workers%20%2B%20R2-F38020?logo=cloudflare&logoColor=white)
![Tests](https://img.shields.io/badge/tests-147%20passing-16a34a)

[Why Helm](#-why-helm) ·
[Use cases](#-use-cases) ·
[Screenshots](#-a-look-inside) ·
[How it works](#-how-it-works) ·
[Features](#-features) ·
[Outputs](#-real-outputs) ·
[Connect your apps](#-connect-your-apps-in-5-minutes) ·
[Deploy](#-deploy-your-own) ·
[Develop](#-develop)

</div>

---

## ✨ Why Helm

You ship on free tiers and trials, so your projects are scattered: three Vercel accounts, two Supabase orgs, a Cloudflare worker, a Railway trial, a pile of repos, and a drawer full of LLM keys. Nothing tells you which of it is **actually working**.

Helm links your accounts once, imports everything, groups each project's repo, deployment, backend and AI keys into one **app**, and then watches all of it, without touching your running apps.

| You ask | Helm answers |
|---|---|
| *Is everything up?* | Live status strip for every URL, 5-minute checks, incidents, uptime and p95 latency |
| *Why is it down?* | Deep health checks name the failing dependency; deploy and CI failures appear next to it |
| *Which LLM key is burning tokens?* | Calls, tokens and cost per key, per model and per app, over 30 days |
| *Is this key still valid?* | Hourly free, read-only key checks, plus expiry warnings before it lapses |
| *Where did that error come from?* | Errors grouped by fingerprint, tagged with the app that sent them |
| *What if I lose it all?* | Daily backups to Cloudflare R2 (stored keys stay encrypted), guarded so you never exceed the free tier |

## 🎯 Use cases

<table>
<tr>
<td width="50%" valign="top">

### 🧭 The multi-account hobbyist
Twelve projects across four Vercel accounts. Link each account once with a read-only token; Helm imports every project and keeps new ones synced every 6 hours. No copy-pasting project IDs.

</td>
<td width="50%" valign="top">

### 🤖 The AI-app builder
Eight apps calling Groq, OpenRouter, OpenAI and NVIDIA. Drop a tiny reporter into each. Helm shows token use per app, which models each key can reach, and flags a key the moment it is rate-limited or rejected.

</td>
</tr>
<tr>
<td valign="top">

### 🚨 The on-call of one
Get a Telegram or email message when a site goes down, recovers, a deploy fails, a GitHub Actions run goes red, or a key is about to expire. Optionally auto-redeploy a dead Vercel project.

</td>
<td valign="top">

### 🗂️ The tidy-minded
Stop listing the same project three times. Helm de-duplicates by URL and links **repo ↔ deployment ↔ backend ↔ LLM keys** under one app name.

</td>
</tr>
</table>

## 🖼️ A look inside

> All screenshots use **fictional demo data** (made-up apps, accounts and numbers), rendered from the real UI.

### Dashboard: everything, at a glance
<img src="docs/assets/screens/dashboard.png" alt="Helm dashboard with project cards and 24-hour status strips" width="100%">

### Apps: repo, deployment, backend and AI keys, together
<img src="docs/assets/screens/apps.png" alt="Apps page grouping repos, deployments, backends and keys per app" width="100%">

### Project page: uptime, latency and deep health check
<img src="docs/assets/screens/project.png" alt="Project page with uptime stats, status history and response-time charts" width="100%">

### Insights: deploys, CI, key status, usage, errors and logins
<img src="docs/assets/screens/insights.png" alt="Insights page with deploy and CI table and API key status" width="100%">

### LLMs: every key grouped by provider
<img src="docs/assets/screens/llms.png" alt="LLMs page with tokens by provider and per-key model usage" width="100%">

### Accounts: many accounts per provider
<img src="docs/assets/screens/accounts.png" alt="Accounts page listing linked provider accounts" width="100%">

## 🧩 How it works

```mermaid
flowchart LR
  subgraph Sources["Your accounts"]
    V[Vercel] --- N[Netlify] --- R[Railway] --- CF[Cloudflare]
    S[Supabase] --- GH[GitHub] --- HF[Hugging Face] --- O[Render / Heroku / DO]
  end
  subgraph Apps["Your apps"]
    A1[App + tiny reporter]
    A2[App + /api/health]
  end
  W["Cloudflare Worker<br/>cron every 5 min"] -->|Bearer CRON_SECRET| H
  Sources -->|"read-only tokens<br/>import, sync, watch"| H
  A1 -->|"x-helm-key<br/>usage + errors"| H
  H -->|"deep checks"| A2
  H(("⎈ Helm<br/>Next.js on Vercel")) <--> DB[(Supabase<br/>Postgres)]
  H -->|daily backup| R2[(Cloudflare R2)]
  H -->|alerts| T["Telegram / Email"]
```

- **Scheduler:** a tiny Cloudflare Worker calls one endpoint every 5 minutes; Helm decides what is due (checks every run; key checks hourly; account sync every 6 h; watchers every 15 min; analysis, backup and pruning daily).
- **Vault:** keys are encrypted with AES-256-GCM before they reach the database and are never shown again, only as `••••••••`.
- **Non-intrusive:** monitoring is read-only and rate-friendly. Apps are only touched if you switch on auto-redeploy.

## 🚀 Features

<table>
<tr><td width="50%" valign="top">

**Monitor**
- Live status history per URL, 5-minute checks
- Incidents, uptime %, avg and p95 latency
- Deep health checks (`{ok, checks}`) with Vercel automation-bypass support
- Optional auto-redeploy when a project goes down

**Watch**
- Vercel deploys, GitHub Actions runs and Supabase project status, polled every 15 minutes
- Alerts only on new failures, and stays quiet for projects paused on purpose

**Keys & LLMs**
- Encrypted key vault, linked to the apps that use them
- Hourly read-only validity check, available-model list, expiry warnings
- Calls, tokens, cost and error rate per key, model and app

</td><td width="50%" valign="top">

**Organise**
- Many accounts per provider (built for free trials)
- Auto-import on link; auto-sync every 6 hours
- Apps group repo, deployments, backend and keys; no duplicates

**Analyse**
- Errors grouped by fingerprint, with the app they came from
- Sign-in analysis, usage graphs, daily analysis snapshots
- Dependency-free SVG charts

**Protect**
- Daily gzip backups to any S3-compatible bucket (Cloudflare R2); stored keys stay encrypted
- Free-tier guard: warn at 7 GB, hard cap at 9 GB, keeps at least 3 backups
- Retention: checks 30 d, events 90 d, analysis kept

</td></tr>
</table>

### Supported services

| Service | What Helm imports | Where to get a token |
|---|---|---|
| **Vercel** | Projects + live URLs (can auto-redeploy) | Account Settings → Tokens |
| **Netlify** | Sites + live URLs (can auto-redeploy) | User settings → Personal access tokens |
| **Cloudflare** | Domains, Pages projects, Workers | My Profile → API Tokens (Zone, Pages, Workers: read) |
| **Supabase** | Projects (monitored via their API address) | Account → Access Tokens |
| **GitHub** | Repositories (+ homepage URL) | Settings → Developer settings → Tokens (read-only) |
| **Railway** · **Render** · **Heroku** · **DigitalOcean** | Services / apps with a public URL | Account settings → Tokens / API Keys |
| **Hugging Face** | Your Spaces | Settings → Access Tokens (read) |

Key checks work out of the box for **OpenAI, Anthropic, Gemini, OpenRouter, Groq, Mistral, Together, DeepSeek, xAI, Hugging Face and GitHub**. Anything else (Fly.io, Neon, AWS, Sentry…) can be added by name + URL and is still monitored.

## 📤 Real outputs

Captured from a running Helm instance seeded with demo data.

**Alert (Telegram / email)**
```text
🔴 notes-api is DOWN
HTTP 503
https://notes-api.example.dev
```

**`GET /api/health`: config status, booleans only, no secrets**
```json
{
  "ok": true,
  "at": "2026-12-21T11:54:55.813Z",
  "config": {
    "masterKey": true,
    "cronSecret": true,
    "serviceRole": true,
    "supabase": true,
    "reporting": true,
    "storage": false
  }
}
```

**`POST /api/report`: an app reports one LLM call** (token counts only, never the prompt or reply)
```console
$ curl -X POST $HELM_URL/api/report \
    -H "x-helm-key: $HELM_KEY" -H "content-type: application/json" \
    -d '{"app":"Storefront","kind":"usage","service":"groq","model":"llama-3.3-70b-versatile",
         "keyName":"GROQ_API_KEY","tokensIn":812,"tokensOut":240,"ok":true,"latencyMs":431}'
{"ok":true}                      # 202

$ curl -X POST $HELM_URL/api/report -d '{}'          # no key
{"error":"unauthorized"}         # 401

$ curl … -d '{"app":"Nope","kind":"usage"}'          # name not in Helm
{"error":"Unknown app"}          # 404
```

**Scheduler endpoint: locked to the cron secret**
```console
$ curl $HELM_URL/api/cron/check
{"error":"unauthorized"}         # 401

$ curl -H "authorization: Bearer $CRON_SECRET" $HELM_URL/api/cron/check
{"ok":true,"ranKeyChecks":false,"analysed":false,"synced":null,"backup":null,"pruned":null}
```

**Test suite**
```console
$ npm test
 Test Files  14 passed (14)
      Tests  147 passed (147)
```

## 🔌 Connect your apps in 5 minutes

Each app sends Helm **token counts, models, errors and a health check**. Nothing about prompts, replies, keys or request bodies is ever sent.

1. Set one shared key: `HELM_INGEST_KEY` in Helm's Vercel project, and the **same value** as `HELM_KEY` in each app.
2. Copy [`docs/reporter/helm-report.mjs`](docs/reporter/helm-report.mjs) into the app and set `APP` to the app's name in Helm.
3. Wrap each LLM call. The response is returned unchanged:

```js
import { trackChat } from './helm-report.mjs'

const res = await trackChat('groq', 'llama-3.3-70b-versatile', 'GROQ_API_KEY',
  () => fetch(url, options))
```

4. Add an `/api/health` route and paste its address on the project's page in Helm.

Without `HELM_KEY` the reporter does nothing, so it is safe to merge first. Full guide: **[docs/REPORTER.md](docs/REPORTER.md)**.

## 🛠️ Deploy your own

| Step | What | Guide |
|---|---|---|
| 1 | Create a dedicated **Supabase** project (Helm is its only tenant) | [DEPLOY.md §1](docs/DEPLOY.md) |
| 2 | Set environment variables on **Vercel** | [DEPLOY.md §2](docs/DEPLOY.md) |
| 3 | Paste the **Cloudflare Worker** scheduler, add a `*/5 * * * *` cron | [DEPLOY.md §3](docs/DEPLOY.md) |
| 4 | Add one GitHub secret (`VERCEL_TOKEN`) | [DEPLOY.md §3b](docs/DEPLOY.md) |
| 5 | Optional: R2 bucket for backups, Telegram / Resend for alerts | [DEPLOY.md](docs/DEPLOY.md) |

Pushing to `main` runs CI, then deploys to Vercel through GitHub Actions.

> ⚠️ **Helm has no login by design.** Anyone who has its address can open it. Keep the URL private and do not publish it. Your keys stay encrypted and are never displayed, but project names, accounts and usage are visible to anyone with the link.

## 🗺️ Repo layout

| Part | Path | What lives here |
|---|---|---|
| Dashboard | `features/dashboard/` | project cards, status strips, add project |
| Project page | `features/projects/` | uptime graphs, incidents, health check, key vault, auto-redeploy |
| Apps · LLMs | `features/apps/` · `features/llms/` | repo/deployment/backend/key grouping; keys by provider |
| Accounts | `features/accounts/` | many accounts per provider, service catalog, backups |
| Insights | `features/insights/` | deploys, key status, LLM usage, errors, logins, history |
| Routes (thin) | `app/` | each `page.tsx` points at its feature; `app/api/*` are the HTTP endpoints |
| Core logic (tested) | `lib/` | `hub.ts`, `vault.ts`, `checker.ts`, `analysis.ts`, `keys.ts`, `ingest.ts`, `providers/*` |
| Data | `supabase/migrations/` | idempotent schema |
| Scheduler | `worker/` | Cloudflare Worker cron |
| Reporter | `docs/reporter/` | zero-dependency drop-in for your apps |
| CI/CD | `.github/workflows/` | `ci.yml`, `deploy.yml` |

## 🧪 Develop

```bash
npm ci
npm test          # 147 tests: vault, checker, providers, hub, reporter, watchers…
npm run dev       # needs the env vars in docs/DEPLOY.md
```

Built with **Next.js 15 (App Router) · TypeScript · Supabase Postgres · Cloudflare Workers + R2 · Vercel · GitHub Actions**.

<div align="center">

<sub>⎈ Helm · steady hands on the wheel</sub>

</div>
