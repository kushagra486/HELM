# Deploying Helm

## 1. Supabase
1. Create a project. Migrations in `supabase/migrations/` are applied automatically by the Deploy workflow (or paste them into the SQL editor).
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
| `HUB_MASTER_KEY` | `openssl rand -base64 32` — **back this up elsewhere**; losing it makes every saved key unreadable. Changing it breaks existing secrets and ingest tokens |
| `CRON_SECRET` | `openssl rand -hex 24` |
| `HUB_URL` | your hub's public URL (shown in app snippets) |
| `RESEND_API_KEY`, `ALERT_EMAIL_TO`, `ALERT_EMAIL_FROM` | email alerts (optional) |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Telegram alerts (optional) |

## 3. Schedule
The `Monitor` GitHub Actions workflow calls `/api/cron/check` every 5 minutes (no Vercel cron, so it works on Vercel Hobby). GitHub's scheduler is best-effort and may lag a few minutes. The hourly (key checks, expiries) and daily (analysis snapshot, 00:00 UTC) jobs ride on the same call. A failed tick turns the workflow red, and GitHub emails you about failed scheduled runs.

## 3b. GitHub Actions secrets (repo → Settings → Secrets and variables → Actions)
`VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_PROJECT_REF`, `CRON_SECRET` (same value as in Vercel), `HELM_URL` (e.g. `https://helm.example.com`, no trailing slash).
Pushing to `main` runs CI, applies new DB migrations, then deploys to Vercel production.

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

Enter the keys only in Vercel's settings, never in chat or the repo. Keep `HUB_MASTER_KEY` safe: without it the encrypted values inside a backup cannot be read.
Other S3-compatible providers (Backblaze B2, Supabase Storage) work with the same five variables.

## 4. Watch the watcher
The hub cannot report its own outage. Add `GET https://<hub>/api/health` to a free external pinger (UptimeRobot, Better Stack) that emails you.

## 5. First run
Sign in → set up the authenticator app → Accounts → connect each provider account (separate entry per account) → Import projects.
Optional: each project page shows a small snippet to send crash reports, LLM usage and login events to the hub.
