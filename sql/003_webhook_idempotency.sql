-- Stripe webhook idempotency. Apply after 001 and 002.
-- Safe to re-run.

-- One row per Stripe event we have started (or finished) fulfilling.
create table if not exists stripe_webhook_events (
  event_id text primary key,
  event_type text not null,
  status text not null default 'processing',
  claimed_at timestamptz not null default now(),
  lease_id text,
  completed_at timestamptz
);

-- Reconcile the duplicated order lines that webhook redeliveries created
-- under the old handler before enforcing uniqueness. For each
-- (order, product) keep the order item whose entitlement the buyer
-- actually used (highest download count, then the earliest row); delete
-- the rest. Deleting an order item cascades to its duplicate entitlements
-- and download tokens.
with entitlement_use as (
  select order_item_id, max(download_count) as used
  from download_entitlements
  group by order_item_id
),
ranked_order_items as (
  select oi.id,
         row_number() over (
           partition by oi.order_id, oi.product_slug
           order by coalesce(entitlement_use.used, -1) desc, oi.created_at, oi.id
         ) as rn
  from order_items oi
  left join entitlement_use on entitlement_use.order_item_id = oi.id
)
delete from order_items
where id in (select id from ranked_order_items where rn > 1);

-- A retry mints a fresh entitlement and token per order item, resetting the
-- buyer's download counter; these constraints end that. Entitlement
-- uniqueness lives in 005, where it is per (order item, file) so a bundle can
-- deliver more than one file.
create unique index if not exists uq_order_items_order_product
  on order_items (order_id, product_slug);
