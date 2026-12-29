-- Core storefront tables for orders, line items, and ebook delivery.
-- Run this against the site Postgres database before taking live payments.
-- This starter does not auto-migrate; apply SQL in order from this folder.

create extension if not exists pgcrypto;

create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  public_reference text not null unique,
  stripe_checkout_session_id text not null unique,
  stripe_payment_intent_id text,
  stripe_customer_id text,
  customer_email text not null,
  customer_name text,
  currency text not null default 'AUD',
  amount_subtotal integer not null,
  amount_total integer not null,
  amount_tax integer,
  amount_shipping integer,
  payment_status text not null,
  fulfilment_status text not null default 'pending',
  order_kind text not null,
  shipping_name text,
  shipping_line1 text,
  shipping_line2 text,
  shipping_city text,
  shipping_state text,
  shipping_postcode text,
  shipping_country text,
  raw_checkout_payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  product_slug text not null,
  sku text not null,
  title text not null,
  product_type text not null,
  quantity integer not null default 1,
  unit_amount integer not null,
  total_amount integer not null,
  metadata jsonb,
  created_at timestamptz not null default now()
);

create table if not exists download_entitlements (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  order_item_id uuid not null references order_items(id) on delete cascade,
  customer_email text not null,
  file_key text not null,
  status text not null default 'active',
  max_downloads integer not null default 5,
  download_count integer not null default 0,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists download_tokens (
  id uuid primary key default gen_random_uuid(),
  entitlement_id uuid not null references download_entitlements(id) on delete cascade,
  token_hash text not null unique,
  status text not null default 'active',
  expires_at timestamptz not null,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists fulfilment_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  event_type text not null,
  payload jsonb,
  created_at timestamptz not null default now()
);
