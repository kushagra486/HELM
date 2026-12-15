-- Deep health checks: a per-project health URL, an optional encrypted Vercel bypass secret, and the reason a check failed.
alter table projects add column if not exists health_url text;
alter table projects add column if not exists bypass_encrypted text;
alter table checks add column if not exists detail text;
