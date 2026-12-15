create extension if not exists pgcrypto;
create table if not exists provider_accounts (id uuid primary key default gen_random_uuid(), provider text not null, label text not null, encrypted_token text not null, status text not null default 'ok', can_write boolean not null default false, created_at timestamptz default now());
create table if not exists projects (id uuid primary key default gen_random_uuid(), name text not null, url text not null default '', host_account_id uuid references provider_accounts(id) on delete set null, repo_account_id uuid references provider_accounts(id) on delete set null, host_ref text, notes text, autorecover boolean not null default false, external_key text unique, created_at timestamptz default now());
create table if not exists checks (id uuid primary key default gen_random_uuid(), project_id uuid not null references projects(id) on delete cascade, status text not null, latency_ms int, http_code int, at timestamptz not null default now());
create index if not exists checks_project_at on checks(project_id, at desc);
create table if not exists incidents (id uuid primary key default gen_random_uuid(), project_id uuid not null references projects(id) on delete cascade, started_at timestamptz not null default now(), resolved_at timestamptz, recovery_tried boolean default false);
create unique index if not exists one_open_incident on incidents(project_id) where resolved_at is null;
create table if not exists secrets (id uuid primary key default gen_random_uuid(), project_id uuid not null references projects(id) on delete cascade, name text not null, service text not null, encrypted_value text not null, expires_at timestamptz, expiry_alerted boolean default false);
create table if not exists alert_log (id uuid primary key default gen_random_uuid(), project_id uuid references projects(id) on delete cascade, kind text not null, detail text, at timestamptz not null default now());
-- Single-owner app: all access goes through the server with the service-role key.
-- RLS on with NO policies = anon/authenticated clients can read and write nothing.
alter table provider_accounts enable row level security; alter table projects enable row level security;
alter table checks enable row level security; alter table incidents enable row level security;
alter table secrets enable row level security; alter table alert_log enable row level security;
