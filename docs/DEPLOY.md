# Deploying Helm

> **⚠ Helm has no login.** Anyone who knows or finds its web address can open it, see your projects and connected accounts, add or remove entries, import projects, trigger redeploys and run backups. Stored tokens and keys stay encrypted and are never shown (not even the last characters), and there is no "reveal" feature. Keep the address private, do not share it or post screenshots, and if you ever want protection again (Cloudflare Access, Vercel Authentication, or a login added back from this repo's history) ask for it.

## 1. Supabase
1. Use a Supabase account dedicated to Helm (separate email, long unique password, authenticator login on that account too). Create a project. Migrations in `supabase/migrations/` are applied automatically by the Deploy workflow (or paste them into the SQL editor).
2. Helm uses Supabase only as its database (no Supabase Auth). You can switch off "Allow new users to sign up" under Authentication anyway.
3. Copy: Project URL, `anon` key, `service_role` key.

## 2. Environment variables (Vercel project settings)
| Name | Value |
|---|---|
| `SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL` | project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | service role key (server only, never `NEXT_PUBLIC_`) |
| `HUB_MASTER_KEY` | a random password of 32+ characters (use your password manager's generator; or `openssl rand -base64 32`) — **back this up elsewhere**; losing it makes every saved key unreadable. Changing it breaks existing secrets and ingest tokens |
| `CRON_SECRET` | `openssl rand -hex 24` |
| `HUB_URL` | your hub's public URL (shown in app snippets) |
| `RESEND_API_KEY`, `ALERT_EMAIL_TO`, `ALERT_EMAIL_FROM` | email alerts (optional) |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Telegram alerts (optional) |

## 3. Schedule (Cloudflare Worker, set up once in the Cloudflare dashboard)
A tiny Worker calls `/api/cron/check` every 5 minutes. It is free (5 cron triggers per account; it only makes one web request, well inside the 10 ms CPU limit) and avoids GitHub Actions minutes.
1. Cloudflare dashboard → Workers & Pages → Create → **Create Worker** → name `helm-scheduler` → Deploy, then **Edit code**, replace everything with the contents of `worker/helm-scheduler.js`, and Deploy.
2. Settings → **Variables and Secrets**: add `HELM_URL` (text) = `https://helm-kushagra486s-projects.vercel.app` and `CRON_SECRET` (secret) = the same value as in Vercel.
3. Settings → **Triggers → Cron Triggers → Add**: `*/5 * * * *`.
4. Watch the first runs under Observability; a failed run (wrong secret, Helm down) shows as an error.
Rebuild the file after editing `worker/src/index.ts` with `npm run build:worker`.
That one call also runs: every 6 h, account sync; hourly, key checks + expiry warnings; daily, 00:00 UTC analysis snapshot, 01:00 UTC backup, 02:00 UTC retention clean-up (checks 30 days, events and log 90 days, analysis snapshots kept).

## 3b. GitHub Actions secret: only one
Repo → Settings → Secrets and variables → Actions: `VERCEL_TOKEN`.
The Vercel team/project IDs and the public `NEXT_PUBLIC_SUPABASE_*` values are not secrets and live in `.github/workflows/deploy.yml` (Vercel does not give variables marked "Sensitive" to `vercel pull`, so the build cannot read them from Vercel).
Pushing to `main` runs CI and then deploys to Vercel production (Vercel's own Git auto-deploy is switched off in `vercel.json`, so there are no double deploys).
**Database changes are not part of the deploy.** The tables in `supabase/migrations/` are idempotent SQL; apply any new migration yourself in the Supabase SQL editor (or ask Claude to apply it) before merging code that needs it. To automate this later, add a `supabase db push --remote --yes` job with the `SUPABASE_ACCESS_TOKEN` and `SUPABASE_DB_PASSWORD` secrets.

## 3c. Backups on Cloudflare R2
Helm backs up its data once a day (01:00 UTC) to an R2 bucket and keeps the newest 14. Secrets and tokens stay encrypted in every backup.

1. Cloudflare dashboard → **R2 Object Storage** → enable R2 (the free allowance is 10 GB storage, free downloads, 1M writes + 10M reads per month; Cloudflare may ask for a payment method to enable R2).
2. **Create bucket** → name it e.g. `helm-backups`. Leave it **private** (do not enable public access / r2.dev).
3. R2 overview → **Manage API tokens** → **Create API token** → permission **Object Read & Write**, scoped to that one bucket only. Copy the **Access Key ID** and **Secret Access Key** (shown once).
4. In Vercel, set:
   | Name | Value |
   |---|---|
   | `S3_ENDPOINT` | `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` (account ID is on the R2 overview page) |
   | `S3_BUCKET` | `helm-backups` |
   | `S3_ACCESS_KEY_ID` | the Access Key ID |
   | `S3_SECRET_ACCESS_KEY` | the Secret Access Key |
   | `S3_REGION` | `auto` |
5. Redeploy, open **Accounts → Storage & backups**, click **Back up now**, and confirm a `backups/<date>.json.gz` file appears.

**Free-tier guard.** R2's free allowance is 10 GB-month of storage, 1M writes and 10M reads a month. Helm's own usage is a handful of operations a day, so storage is the only thing that can grow. Helm warns by email/Telegram (once a week) when backups pass 7 GB, never lets the bucket pass 9 GB (it deletes the oldest backups first, keeping at least 3, and if that is not enough it skips the upload and alerts), and shows usage on Accounts → Storage & backups. Change the levels with `S3_BUDGET_WARN_BYTES` and `S3_BUDGET_MAX_BYTES`. Do not store other things in this bucket: Helm can only count its own `backups/` files.

Enter the keys only in Vercel's settings, never in chat or the repo. Keep `HUB_MASTER_KEY` safe: without it the encrypted values inside a backup cannot be read.
Other S3-compatible providers (Backblaze B2, Supabase Storage) work with the same five variables.

## 4. Watch the watcher
The hub cannot report its own outage. Add `GET https://<hub>/api/health` to a free external pinger (UptimeRobot, Better Stack) that emails you.

## 5. First run
Sign in → set up the authenticator app → Accounts → connect each provider account (separate entry per account) → Import projects.
Optional: each project page shows a small snippet to send crash reports, LLM usage and login events to the hub.
