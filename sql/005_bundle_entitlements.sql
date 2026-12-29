-- A bundle can include more than one downloadable file, so an entitlement is
-- unique per (order item, file) instead of per order item.
-- Apply after 001-004. Safe to re-run.
--
-- Live sites: deploy the code that ships with this file first, then run it.
-- The new entitlement writer works on both the old and new index; the old
-- writer stops working once the old index is dropped. Until this runs, a
-- bundle carrying more than one file fails its webhook and Stripe retries it,
-- so run it straight after the deploy.
--
-- Rollback: once a bundle has granted several files, the old per-order-item
-- index cannot be restored without first deciding which rows to keep.

drop index if exists uq_download_entitlements_order_item;

create unique index if not exists uq_download_entitlements_order_item_file
  on download_entitlements (order_item_id, file_key);
