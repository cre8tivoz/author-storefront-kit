# Storefront SQL

This kit includes a thin Postgres access layer. It does **not** run migrations for you automatically at runtime.

Before taking a site live:

1. Provision a Postgres-compatible database (such as [Neon](https://neon.com) or [Supabase](https://supabase.com)):
   - **Cloudflare Workers:** Connect your Postgres database to your Worker using a Cloudflare **Hyperdrive** binding (`HYPERDRIVE` in `cloudflare.config.ts`) for edge connection pooling.
   - **Vercel:** Connect Neon (or another Postgres provider) and set `POSTGRES_URL` (plus `POSTGRES_PRISMA_URL` / `POSTGRES_URL_NON_POOLING` if provided) in your Vercel project environment variables.
2. Apply every file in this folder in numbered order:
   - `001_init_storefront.sql` — orders, order items, entitlements, download tokens
   - `002_waitlist_auth_uploads.sql` — waitlist, magic-link sessions, rate limits, upload audit
   - `003_webhook_idempotency.sql` — Stripe webhook claims and order-line uniqueness
   - `004_admin_auth_events.sql` — admin sign-in audit
   - `005_bundle_entitlements.sql` — one entitlement per order item and file, for bundles

`npm run db:migrate` applies every file in the folder on each run and keeps no ledger, so each file must stay safe to re-run on a fresh database.

Upgrading a live site to `005`: deploy the matching code first, then run the migration straight away. The header of `005_bundle_entitlements.sql` explains why. (For targeted live upgrades, apply only the new migration file rather than replaying earlier scripts — see `docs/08-operations.md`.)

Apply directly from the repo once your Postgres connection string is in `.env` or `.env.local`:

```bash
npm run db:migrate
```

`db:migrate` reads `.env.local` / `.env` from the repo root when present and connects directly to Postgres (preferring `POSTGRES_URL_NON_POOLING` for DDL when available). You can also run the SQL files manually in your Neon or Supabase SQL editor.
