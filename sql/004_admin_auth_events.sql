-- Admin sign-in audit trail. Apply after 001 and 002.
-- Safe to re-run.

create table if not exists admin_auth_events (
  id uuid primary key default gen_random_uuid(),
  event text not null check (event in ('issued', 'succeeded', 'failed')),
  email text,
  ip_hash text,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists admin_auth_events_created_idx
  on admin_auth_events (created_at desc);

create index if not exists admin_auth_events_email_idx
  on admin_auth_events (lower(email), created_at desc);
