-- Waitlist, magic-link sessions, rate limits, and gated ebook upload audit.
-- Apply after 001_init_storefront.sql.

create table if not exists waitlist_signups (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  product_slug text not null,
  book_slug text not null,
  source text not null default 'storefront',
  ip_hash text,
  created_at timestamptz not null default now(),
  unique (email, product_slug)
);

create index if not exists waitlist_signups_product_idx
  on waitlist_signups (product_slug, created_at desc);

create table if not exists magic_link_tokens (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  purpose text not null check (purpose in ('admin', 'customer')),
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists magic_link_tokens_email_idx
  on magic_link_tokens (email, created_at desc);

create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  role text not null check (role in ('admin', 'customer')),
  token_hash text not null unique,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists sessions_email_idx
  on sessions (email, expires_at desc);

create table if not exists rate_limit_events (
  id uuid primary key default gen_random_uuid(),
  bucket text not null,
  key_hash text not null,
  created_at timestamptz not null default now()
);

create index if not exists rate_limit_events_lookup_idx
  on rate_limit_events (bucket, key_hash, created_at desc);

create table if not exists ebook_uploads (
  id uuid primary key default gen_random_uuid(),
  product_slug text not null,
  file_key text not null,
  content_type text not null,
  byte_size integer not null,
  uploaded_by text not null,
  created_at timestamptz not null default now()
);
