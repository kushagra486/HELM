-- One append-only event log: usage, error, login, hub_login, keycheck, analysis
create table if not exists events (id uuid primary key default gen_random_uuid(), kind text not null, project_id uuid references projects(id) on delete cascade, secret_id uuid references secrets(id) on delete cascade, at timestamptz not null default now(), data jsonb not null default '{}');
create index if not exists events_kind_at on events(kind, at desc); create index if not exists events_project_kind_at on events(project_id, kind, at desc);
alter table events enable row level security;
