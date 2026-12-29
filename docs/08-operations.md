# Operations: hosting, migrations, auth, library, and uploads

This guide covers everything needed to take an Author Storefront Kit site live safely on **Cloudflare Workers** or **Vercel**, including database migrations, private ebook storage, Stripe webhooks, magic-link authentication, and security operations.

---

## Database migrations (`sql/001`–`005`)

Apply all five numbered SQL files in order before accepting live checkouts or sign-ins:

1. `sql/001_init_storefront.sql` — `orders`, `order_items`, `download_entitlements`, `download_tokens`, `fulfilment_events`
2. `sql/002_waitlist_auth_uploads.sql` — `waitlist_signups`, `magic_link_tokens`, `sessions`, `rate_limit_buckets`, `ebook_uploads`
3. `sql/003_webhook_idempotency.sql` — `webhook_events` claim/lease table and order-line uniqueness
4. `sql/004_admin_auth_events.sql` — `admin_auth_events` sign-in audit table
5. `sql/005_bundle_entitlements.sql` — unique entitlements per `(order_item_id, file_key)` so bundles can grant multiple ebooks

### Fresh install

For a brand-new database (Neon, Supabase, or any Postgres-compatible instance), set `POSTGRES_URL_NON_POOLING` (preferred for DDL) or `POSTGRES_URL` in `.env` or `.env.local` and run:

```bash
npm run db:migrate
```

Each script in `sql/` is written to be idempotent for fresh provisioning.

### Upgrading a live database safely

Do **not** blindly run the all-files `npm run db:migrate` command or `npm run storage:provision` against an existing production database when applying a targeted upgrade — `003_webhook_idempotency.sql`, for example, includes duplicate-order cleanup logic meant for initial enforcement, and `005_bundle_entitlements.sql` drops the old per-order-item index.

Instead:

- **Pin your exact target database/branch** before running any DDL.
- **Test on a branch or staging copy first**, verifying table columns, constraints, and indexes.
- **Adding `004_admin_auth_events.sql` to an existing `001`–`003` database:** Apply `sql/004_admin_auth_events.sql` alone inside a transaction with a short `lock_timeout`. Because the table is additive, it can be applied before deploying the updated app code without affecting active sessions or orders.
- **Upgrading to `005_bundle_entitlements.sql`:** Deploy the matching application code **first**, then run `sql/005_bundle_entitlements.sql` immediately afterwards. The updated entitlement writer works with both the old and new indexes, whereas older writers stop working once the old index is dropped.

---

## Option A: Cloudflare Workers setup (Free commercial tier)

Cloudflare's free plan permits commercial use and offers generous free allowances for Workers, Hyperdrive, and **10 GB/month of R2 storage**. (Note: Cloudflare requires a payment method on file to activate R2, even when your usage stays within the $0 free tier.)

### 1. Create a Postgres database (Neon or Supabase)

Provision a free Postgres database at [Neon](https://neon.com) or [Supabase](https://supabase.com) and run the SQL migrations locally using your direct connection string:

```bash
POSTGRES_URL_NON_POOLING="postgres://..." npm run db:migrate
```

### 2. Create a private R2 bucket

In the Cloudflare dashboard (or via `cf` / Wrangler CLI):

1. Create an R2 bucket (for example, `author-ebooks`). Keep public `r2.dev` access **disabled** — ebooks are never served directly from R2 URLs.
2. Uncomment `EBOOKS_BUCKET: bindings.r2({ name: "your-ebooks-bucket" })` in `cloudflare.config.ts` and set `name` to your bucket name.

### 3. Create a Hyperdrive configuration

Cloudflare Workers use Hyperdrive to pool connections to external Postgres databases over edge sockets:

1. Create a Hyperdrive config via the Cloudflare dashboard or CLI pointing to your Neon or Supabase connection string:
   ```bash
   npx cf hyperdrive configs create author-db --connection-string="postgres://user:password@host:5432/database"
   # or: npx wrangler hyperdrive create author-db --connection-string="postgres://user:password@host:5432/database"
   ```
2. Uncomment `HYPERDRIVE: bindings.hyperdrive({ id: "your-hyperdrive-config-id" })` in `cloudflare.config.ts` and set `id` to your new Hyperdrive ID.

### 4. Configure environment variables & secrets

Set non-secret variables in `cloudflare.config.ts` (or the Cloudflare dashboard) and sensitive values via the Cloudflare Dashboard (**Workers & Pages → Settings → Variables and Secrets**), `npx wrangler secret put <SECRET_NAME> --name <YOUR_WORKER_NAME>`, or `cf deploy --secrets-file`:

```bash
npx wrangler secret put STRIPE_SECRET_KEY --name <YOUR_WORKER_NAME>
npx wrangler secret put STRIPE_WEBHOOK_SECRET --name <YOUR_WORKER_NAME>
npx wrangler secret put RESEND_API_KEY --name <YOUR_WORKER_NAME>
npx wrangler secret put CLIENT_KEY_HASH_SECRET --name <YOUR_WORKER_NAME>
npx wrangler secret put ADMIN_EMAILS --name <YOUR_WORKER_NAME>
```

Also set `SITE_URL`, `ORDER_FROM_EMAIL`, `ADMIN_NOTIFICATION_EMAIL`, `PUBLIC_SITE_THEME`, `PUBLIC_SHOW_THEME_SWITCHER=false`, and `PUBLIC_KIT_DEMO_MODE=false`.

### 5. Deploy manually or with GitHub Workers Builds

To deploy directly from the terminal, run:

```bash
npm run deploy:cloudflare   # runs astro build && cf deploy
```

Or connect your GitHub repository in **Cloudflare Dashboard → Workers & Pages → Create → Workers**, and configure the build:

- **Build command:** `npm run build:cloudflare`
- **Deploy command:** `npx cf deploy`
- **Production branch:** `main`

Cloudflare automatically installs dependencies, builds the Astro Workers bundle, and deploys on every push.

---

## Option B: Vercel setup (Hobby for demos / Pro for live sales)

> **Commercial-use reminder:** Vercel's free Hobby plan prohibits commercial sites. You may test or preview on Hobby, but **upgrade to Vercel Pro before accepting real customer orders.**

### Option B1 — Provision script (requires a Vercel token)

1. Create a Vercel token with Storage + Integrations scope.
2. Run:

```bash
export VERCEL_TOKEN=your_token
export VERCEL_SCOPE=your-vercel-team-or-username
export VERCEL_PROJECT=your-vercel-project-name
npm run storage:provision
```

This links the project, attaches Neon Postgres via Vercel Marketplace if missing, creates a private Vercel Blob store (`<project>-ebooks`), pulls `.env.local`, and runs `npm run db:migrate`.

### Option B2 — Vercel dashboard

1. Open your project in the Vercel dashboard → **Storage**.
2. **Connect Database** → Neon → create a database. Vercel injects `POSTGRES_URL`, `POSTGRES_PRISMA_URL`, and `POSTGRES_URL_NON_POOLING`.
3. **Create Blob Store** → choose **Private** access (or follow token-gated streaming), and connect it to Production and Preview. Vercel injects `BLOB_READ_WRITE_TOKEN`.
4. Pull env locally: `npx vercel env pull .env.local --environment production`
5. Apply SQL: `npm run db:migrate` (reads `.env.local` automatically)
6. Confirm env vars: `npm run storage:check`

### Vercel build & environment variables

Vercel uses the default `npm run build` command. Set these variables in **Project Settings → Environment Variables** (Production, and Preview if testing):

- `SITE_URL` — your production origin (e.g. `https://books.example.com`)
- `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`
- `CLIENT_KEY_HASH_SECRET` — generate with `openssl rand -hex 32`
- `ADMIN_EMAILS` — comma-separated studio allowlist (required for `/admin` access)
- `RESEND_API_KEY`, `ORDER_FROM_EMAIL`, `ADMIN_NOTIFICATION_EMAIL`
- `PUBLIC_SITE_THEME`, `PUBLIC_SHOW_THEME_SWITCHER=false`, `PUBLIC_KIT_DEMO_MODE=false`

---

## Stripe Checkout & webhooks

1. Create products and prices in Stripe, and paste each `price_...` ID into the corresponding product file in `src/content/products/*.md`.
2. In Stripe Dashboard → **Developers → Webhooks**, add an endpoint pointing to:
   ```txt
   https://your-domain.example/api/stripe-webhook
   ```
3. Subscribe to these events:
   - `checkout.session.completed`
   - `checkout.session.async_payment_succeeded`
   - `checkout.session.async_payment_failed`
4. Copy the signing secret (`whsec_...`) into `STRIPE_WEBHOOK_SECRET`.

Signature verification uses `stripe.webhooks.constructEventAsync(...)`, which relies on Web Crypto and works seamlessly in both Cloudflare Workers and Vercel/Node.js runtimes. Webhook processing is idempotent via the `webhook_events` table, and bundle/digital file keys are snapshotted at checkout creation time.

For local testing:

```bash
npm run dev
stripe listen --forward-to localhost:4321/api/stripe-webhook
```

---

## Magic links, sessions, and Studio access

`/login` emails a single-use 15-minute link to `/login/confirm`. The token is consumed only when the reader clicks **Continue** (`POST /api/auth/verify`), preventing corporate or webmail link-scanners from burning tokens prematurely.

- **Admin (`/admin`):** Email must be listed in `ADMIN_EMAILS` (comma-separated). `ADMIN_NOTIFICATION_EMAIL` does **not** grant login access. The allowlist is re-checked on every request.
- **Reader (`/library`):** Email must already exist on a recorded order or download entitlement.
- **No account enumeration:** Unknown email addresses receive the exact same confirmation screen ("If we can sign in…").
- **Storage & cookies:** Tokens and session identifiers are stored as SHA-256 hashes. Session cookies are `HttpOnly`, `SameSite=Lax`, `Secure` over HTTPS, with a 7-day TTL. Logging out revokes every live session for that email when the presented token is active and still authorized.

### Durable admin offboarding

Removing an address from `ADMIN_EMAILS` blocks access on the next request to updated deployments, but does not delete existing `sessions` or unredeemed `magic_link_tokens`. For durable offboarding:

1. Remove the address from `ADMIN_EMAILS` and deploy to every environment. Disable or protect older deployments sharing the same database.
2. Briefly pause sign-in issuance and verification across environments sharing the database and drain in-flight requests (since `consumeMagicLink` and `createSession` run as separate queries).
3. Revoke live sessions and burn outstanding tokens for the removed address:
   ```sql
   update sessions
   set revoked_at = now()
   where lower(email) = 'former@studio.example' and revoked_at is null;

   update magic_link_tokens
   set used_at = now()
   where lower(email) = 'former@studio.example' and used_at is null;
   ```
4. Verify no active session or unused unexpired link remains before resuming sign-in.

---

## Demo-mode safety warning (`PUBLIC_KIT_DEMO_MODE`)

> **WARNING:** `PUBLIC_KIT_DEMO_MODE` **must stay `false` or unset in production.**

When `PUBLIC_KIT_DEMO_MODE=true` **and** Resend is not configured (`RESEND_API_KEY` or `ORDER_FROM_EMAIL` missing), `/login` allows two fixed demo identities (`admin@kit.demo` and `reader@kit.demo` after `npm run demo:seed-reader`) to mint a session server-side without an email inbox. Real customer emails and `ADMIN_EMAILS` addresses still require emailed magic links.

Leaving `PUBLIC_KIT_DEMO_MODE` unset (or `false`) disables demo sign-ins and rejects any existing `admin@kit.demo` session on its next request. If you ever ran a deployment with `PUBLIC_KIT_DEMO_MODE=true` and are transitioning it to live use, unset `PUBLIC_KIT_DEMO_MODE`, deploy, and revoke active demo/pre-launch sessions:

```sql
update sessions
set revoked_at = now()
where revoked_at is null and expires_at > now();

update magic_link_tokens
set used_at = now()
where used_at is null and expires_at > now();
```

`PUBLIC_SHOW_THEME_SWITCHER` is purely cosmetic and never affects authentication.

---

## Admin sign-in audit (`admin_auth_events`)

`sql/004_admin_auth_events.sql` records admin sign-in telemetry in `admin_auth_events`:

- `issued` — an admin sign-in link was emailed (skipped when Resend is unconfigured)
- `succeeded` — a valid admin link was redeemed into a session
- `failed` — a well-formed token was rejected (expired, already used, or unknown; `email` is `NULL` because no identity can be trusted from a rejected token)

Each row logs `email`, `ip_hash` (keyed with `CLIENT_KEY_HASH_SECRET`, or `NULL` if IP is unavailable), `user_agent`, and timestamp. Audit writes are best-effort on a separate audit DB connection with a 1-second timeout so slow logging never blocks sign-in.

---

## Paperback interest waitlist

Coming-soon SKUs (`comingSoonLabel` in product frontmatter) show an email interest form instead of a buy button and post to `POST /api/waitlist`:

- Same-origin check against the request host or `SITE_URL`
- Honeypot field (`company_website`)
- Normalized email address
- Client IP stored as an HMAC-SHA256 hash using `CLIENT_KEY_HASH_SECRET` (never raw IP)
- Postgres rate limits per IP and email
- Duplicate `(email, product_slug)` pairs ignored silently
- Admin notification sent via Resend; shopper sees `/interest-recorded` without revealing whether the address was already registered

---

## Client-key HMAC hashing (`CLIENT_KEY_HASH_SECRET`)

Rate-limit buckets, `waitlist_signups.ip_hash`, and `admin_auth_events.ip_hash` store an HMAC-SHA256 digest keyed with `CLIENT_KEY_HASH_SECRET` (`openssl rand -hex 32`), never raw client IPs or `SITE_URL`-derived hashes.

- **Missing secret fails closed:** Checkout, magic-link verification, and download requests return `500` rather than bypassing per-IP rate limits when `CLIENT_KEY_HASH_SECRET` is missing.
- **Rotation:** Rotating the secret is safe; existing rate-limit buckets simply reset and age out after two days.

---

## Customer library

Authenticated readers visit `/library` to view every digital entitlement matching their session email. Clicking **Email a new link** mints a fresh download token (still governed by the entitlement's `max_downloads` cap) and sends an escaped HTML email with the new `/download/[token]` URL.

---

## Gated ebook uploads (`/admin`)

Authors and operators sign in to `/admin` to upload or replace digital editions for products configured with `productType: digital` and an `ebookFileKey`:

- Requires an active admin session (`ADMIN_EMAILS`) and same-origin `POST /api/admin/upload`
- Rate-limited per admin email and per IP (10 uploads/hour)
- `ebookFileKey` must match `ebooks/{safe-name}.epub|pdf` with no path traversal (`..` or `\`)
- **40 MB maximum file size**
- **Magic-byte inspection:** File header bytes must match the file extension (`%PDF` for `.pdf`, `PK` ZIP header for `.epub`)
- Overwrites in place at the exact `ebookFileKey` so existing catalog keys and customer entitlements remain intact
- Logs every upload in `ebook_uploads` (product slug, file key, content type, byte size, uploader email)
- **Token-only delivery:** Files are stored in private R2 (`EBOOKS_BUCKET`) or Vercel Blob and streamed only as `Content-Disposition: attachment` via `GET /download/[token]`. Never expose direct R2 or Blob URLs in pages, API responses, or emails.

---

## Fonts and images

- Display (`Cormorant Garamond`) and body (`Inter`) fonts are self-hosted via `@fontsource/cormorant-garamond` and `@fontsource/inter`.
- Book covers and author portraits live in `src/assets/` and render responsively through Astro `<Image>`.
- Social share images live in `public/og/*.jpg` (with lightweight SVG fallbacks).

---

## Local `.env` reference

```dotenv
SITE_URL=http://localhost:4321
ADMIN_EMAILS=you@example.com
CLIENT_KEY_HASH_SECRET=replace-with-32-random-bytes-of-hex
PUBLIC_SHOW_THEME_SWITCHER=true
PUBLIC_KIT_DEMO_MODE=false
```

In production, always set `SITE_URL` to your canonical `https://` origin, set `PUBLIC_SHOW_THEME_SWITCHER=false`, and keep `PUBLIC_KIT_DEMO_MODE=false`.
