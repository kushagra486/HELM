# Deploying Helm

## 1. Supabase
1. Use a Supabase account dedicated to Helm (separate email, long unique password, authenticator login on that account too). Create a project. Migrations in `supabase/migrations/` are applied automatically by the Deploy workflow (or paste them into the SQL editor).
2. Auth → turn **off** "Allow new users to sign up". Create your single user (Auth → Users) with email + strong password.
3. Auth → Multi-Factor → enable TOTP.
4. Copy: Project URL, `anon` key, `service_role` key.

## 2. Environment variables (Vercel project settings)
| Name | Value |
|---|---|
| `SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL` | project URL |
| `SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | service role key (server only, never `NEXT_PUBLIC_`) |
| `OWNER_EMAIL` | your login email — nobody else can pass |
| `HUB_MASTER_KEY` | a random password of 32+ characters (use your password manager's generator; or `openssl rand -base64 32`) — **back this up elsewhere**; losing it makes every saved key unreadable. Changing it breaks existing secrets and ingest tokens |
| `CRON_SECRET` | `openssl rand -hex 24` |
| `HUB_URL` | your hub's public URL (shown in app snippets) |
| `RESEND_API_KEY`, `ALERT_EMAIL_TO`, `ALERT_EMAIL_FROM` | email alerts (optional) |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Telegram alerts (optional) |

## 3. Schedule (Cloudflare Worker)
A Cloudflare Worker (`worker/`) calls `/api/cron/check` every 5 minutes. It is free (5 cron triggers per account; the Worker only makes one web request, well inside the 10 ms CPU limit) and it avoids GitHub Actions minutes: a GitHub cron every 5 min would use about 8,640 runs a month and exhaust the 2,000 free minutes of a private repo. `monitor.yml` is kept as a manual fallback only.
That one call also runs: every 6 h, account sync; hourly, key checks + expiry warnings; daily, 01:00 UTC backup, 02:00 UTC retention clean-up (checks 30 days, events and log 90 days, analysis snapshots kept), 00:00 UTC analysis snapshot.
A failed run (wrong secret, Helm down) shows as a failed cron run in Cloudflare (Workers → helm-scheduler → Observability).

## 3b. GitHub Actions secrets (repo → Settings → Secrets and variables → Actions)
`VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_PROJECT_REF`, `CRON_SECRET` (same value as in Vercel), `HELM_URL` (e.g. `https://helm.example.com`, no trailing slash), `CLOUDFLARE_API_TOKEN` (template "Edit Cloudflare Workers"), `CLOUDFLARE_ACCOUNT_ID`.
Pushing to `main` runs CI, applies new DB migrations, deploys to Vercel production (Vercel's own Git auto-deploy is switched off in `vercel.json` so there are no double deploys), and deploys the scheduler Worker when `worker/` changes.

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
