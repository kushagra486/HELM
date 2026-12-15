# Deploying Project Hub

## 1. Supabase
1. Create a project. Run `supabase/migrations/0001_init.sql` then `0002_events.sql` (SQL editor).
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
`vercel.json` runs `/api/cron/check` every 5 minutes. **Vercel Hobby only allows daily crons**, so on Hobby either upgrade to Pro, or point a free external scheduler (e.g. cron-job.org) at
`GET https://<hub>/api/cron/check` with header `Authorization: Bearer <CRON_SECRET>` every 5 min.
Hourly (key checks, expiry warnings) and daily (analysis snapshot at 00:00 UTC) jobs ride on the same call.

## 4. Watch the watcher
The hub cannot report its own outage. Add `GET https://<hub>/api/health` to a free external pinger (UptimeRobot, Better Stack) that emails you.

## 5. First run
Sign in → set up the authenticator app → Accounts → connect each provider account (separate entry per account) → Import projects.
Optional: each project page shows a small snippet to send crash reports, LLM usage and login events to the hub.
