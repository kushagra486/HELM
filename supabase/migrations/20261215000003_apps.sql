-- Apps group a project's repo, deployments, backend and AI services; keys can serve several apps.
create table if not exists apps (id uuid primary key default gen_random_uuid(), name text not null unique, notes text, created_at timestamptz default now());
create table if not exists app_links (id uuid primary key default gen_random_uuid(), app_id uuid not null references apps(id) on delete cascade, kind text not null check (kind in ('repo','deployment','backend','llm','worker','other')), label text not null, url text, ref text, provider text, unique (app_id, kind, label));
create table if not exists secret_apps (secret_id uuid not null references secrets(id) on delete cascade, app_id uuid not null references apps(id) on delete cascade, primary key (secret_id, app_id));
alter table projects add column if not exists app_id uuid references apps(id) on delete set null;
alter table secrets alter column project_id drop not null;
alter table apps enable row level security; alter table app_links enable row level security; alter table secret_apps enable row level security;
