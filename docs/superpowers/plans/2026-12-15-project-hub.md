# Project Hub Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A private single-owner dashboard that registers projects across many provider accounts, vaults their keys, monitors uptime, alerts, and optionally auto-recovers.

**Architecture:** Next.js (App Router, TypeScript) UI + route handlers; Supabase Postgres/Auth for data and owner login (MFA); a protected cron route runs checks every 5 min. Provider integrations sit behind one `ProviderAdapter` interface so multiple accounts per provider are just rows.

**Tech Stack:** Next.js 15, TypeScript, Supabase (Postgres, Auth, RLS), Vitest, Node `crypto` (AES-256-GCM), Resend (email).

**Spec:** docs/superpowers/specs/2026-12-15-project-hub-design.md

## Global Constraints
- Secrets: AES-256-GCM, master key only in env `HUB_MASTER_KEY` (32 bytes, base64); never in DB.
- No API response, log line or page may contain a full secret after save; only `mask()` output (last 4 chars).
- Monitoring is outbound-only; auto-recovery is OFF per project by default.
- Single owner; login requires MFA; RLS on every table.
- Down = 3 consecutive failed checks; check timeout 10 s.

## Review Focus
- Provider token revoked/expired → account shows "needs attention", other accounts unaffected.
- Target URL redirects, 403/401 behind auth, or slow (>10 s) → classified (up/slow/down) not crashed.
- Two accounts of same provider with same project name → no collision.
- Cron fires twice / overlaps → no duplicate alerts.
- Decrypt with wrong/rotated master key → clear error, no partial plaintext.

---

### Task 1: Scaffold, schema, owner auth
**Files:** Create `package.json`, `app/`, `supabase/migrations/0001_init.sql`, `lib/supabase.ts`, `middleware.ts`; Test `tests/rls.test.ts`
**Interfaces:** Produces tables `provider_accounts(id,provider,label,encrypted_token,scopes,status)`, `projects(id,name,url,host_account_id,repo_account_id,notes,autorecover bool default false,host_ref)`, `checks(id,project_id,status,latency_ms,http_code,at)`, `incidents(id,project_id,started_at,resolved_at)`, `secrets(id,project_id,name,service,encrypted_value,expires_at)`, `alert_log(id,project_id,kind,at,detail)`.
- [ ] Write `rls.test.ts`: anon client reading each table returns zero rows / error.
- [ ] Run it; expect FAIL.
- [ ] Write migration with RLS enabled, policy `auth.uid() = owner`; middleware redirects unauthenticated and non-MFA sessions to `/login`.
- [ ] Run test; expect PASS. Commit.

### Task 2: Vault crypto
**Files:** Create `lib/vault.ts`; Test `tests/vault.test.ts`
**Produces:** `encrypt(plain:string):string`, `decrypt(blob:string):string`, `mask(plain:string):string` (→ `••••1234`).
- [ ] Tests: round-trip; two encrypts of same text differ; tampered blob throws `VaultError`; wrong key throws `VaultError` (Review Focus); `mask("abcd1234")==="••••1234"`, short strings fully masked.
- [ ] Implement with random 12-byte IV, auth tag, format `v1:iv:tag:ct` base64. Run; PASS. Commit.

### Task 3: Provider adapters (multi-account)
**Files:** Create `lib/providers/types.ts`, `github.ts`, `cloudflare.ts`, `supabase.ts`, `vercel.ts`, `netlify.ts`, `index.ts`; Test `tests/providers.test.ts` (mocked fetch)
**Produces:**
```ts
type RemoteResource = { externalId:string; name:string; url?:string; kind:'site'|'repo'|'db'|'worker' }
interface ProviderAdapter {
  verify(token:string): Promise<{ok:boolean; identity?:string}>
  listResources(token:string): Promise<RemoteResource[]>
  redeploy?(token:string, ref:string): Promise<void>   // vercel, netlify only
}
getAdapter(provider:Provider): ProviderAdapter
```
- [ ] Tests per adapter with recorded fixtures: `verify` ok/401, `listResources` maps fields, 401 mid-list returns error not throw-through.
- [ ] Implement each against the provider's REST API with Bearer token; Run; PASS. Commit.

### Task 4: Accounts and projects API/UI
**Files:** Create `app/api/accounts/route.ts`, `app/api/accounts/[id]/import/route.ts`, `app/api/projects/route.ts`, `app/accounts/page.tsx`, `app/projects/new/page.tsx`; Test `tests/accounts.test.ts`
- [ ] Tests: POST account stores encrypted token and response contains only `mask`; token failing `verify` is rejected; import from account A and B with identical names creates two projects keyed by `(host_account_id, external_id)`; revoked token sets `status='needs_attention'` for that account only.
- [ ] Implement routes; import is idempotent. Run; PASS. Commit.

### Task 5: Health checker
**Files:** Create `lib/checker.ts`; Test `tests/checker.test.ts`
**Produces:** `checkUrl(url:string):Promise<{status:'up'|'slow'|'down'; latencyMs:number; httpCode?:number}>`, `evaluateIncident(recent:Check[]):'open'|'resolve'|'none'`.
- [ ] Tests: 200 fast=up; 200 >3 s=slow; 5xx, timeout (10 s), DNS failure=down; 401/403 = up (reachable); redirect followed; 3 consecutive down → `'open'`; first up after open → `'resolve'`.
- [ ] Implement with `fetch` + AbortController. Run; PASS. Commit.

### Task 6: Cron runner + alerts
**Files:** Create `app/api/cron/check/route.ts`, `lib/alerts.ts`; Test `tests/cron.test.ts`
**Produces:** `sendAlert(kind:'down'|'recovered'|'expiring', project, detail):Promise<void>` (email via Resend, Telegram if configured).
- [ ] Tests: route rejects without `CRON_SECRET`; runs checks in parallel, stores rows; opening an incident sends exactly one alert even if route is invoked twice concurrently (lock via unique open-incident index); recovery sends one "recovered".
- [ ] Implement. Run; PASS. Commit.

### Task 7: Auto-recovery
**Files:** Create `lib/recover.ts`; Test `tests/recover.test.ts`
**Produces:** `attemptRecovery(project):Promise<'redeployed'|'skipped'|'failed'>`
- [ ] Tests: `autorecover=false` → skipped; host adapter lacks `redeploy` → skipped + alert says manual action; at most one attempt per incident; result written to `alert_log`.
- [ ] Implement; call from cron after incident opens. Run; PASS. Commit.

### Task 8: Secrets vault + expiries
**Files:** Create `app/api/secrets/route.ts`, `app/api/secrets/[id]/reveal/route.ts`, `app/projects/[id]/secrets.tsx`; Test `tests/secrets.test.ts`
- [ ] Tests: list returns masks only; reveal requires fresh re-auth (≤5 min) else 403; `expires_at` within 14 days triggers `sendAlert('expiring')` once.
- [ ] Implement. Run; PASS. Commit.

### Task 9: Dashboard UI
**Files:** Create `app/page.tsx`, `app/projects/[id]/page.tsx`, `components/StatusDot.tsx`, `components/UptimeBar.tsx`
- [ ] Test (`tests/ui.test.tsx`): cards render status dot per project, grouped filter by provider account; project page shows 30-day uptime % and incident list.
- [ ] Implement; verify in browser at 375 px and desktop. Commit.

### Task 10: Self-watch + deploy
**Files:** Create `docs/DEPLOY.md`, `vercel.json` (cron every 5 min)
- [ ] Document env vars (`HUB_MASTER_KEY`, `CRON_SECRET`, Supabase keys, Resend key) and setting up an external free pinger on `/api/health` so the hub itself is watched (hub can't watch itself).
- [ ] Deploy; run cron once manually; confirm a check row appears. Commit.

## Self-review
Spec coverage: registry (4), multi-account (3,4), import (4), monitoring (5,6), alerts (6), auto-recovery (7), vault (2,8), expiries (8), history (9). Types consistent: `ProviderAdapter`, `Check`, `sendAlert` names match across tasks.
