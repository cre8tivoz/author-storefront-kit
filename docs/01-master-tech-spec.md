# Master tech spec

## Product definition

A fast, open-source, direct-sales storefront starter for self-published authors.

The system is designed to support:

- one author per site
- one domain per site
- one Stripe account per site
- physical books (paperbacks, hardcovers, signed editions)
- ebooks (PDF and EPUB)
- bundles (combining physical editions and multiple digital files)
- brand reskinning through design tokens (`literary`, `noir`, and `minimal` in one repository)

This is a reusable single-author starter system, not a multi-vendor marketplace.

## Locked decisions

### Platform
- Framework: Astro (static-first with server-rendered commerce and auth endpoints)
- Hosting: **Cloudflare Workers** (free tier permits commercial sales) OR **Vercel** (Hobby for non-commercial demos; Vercel Pro required for commercial sales)
- Payments: Stripe Checkout
- Order trigger: Stripe webhook (`constructEventAsync` for cross-runtime compatibility)
- Data layer: Postgres-compatible database (direct connection such as Neon/Supabase on Vercel, or via **Cloudflare Hyperdrive** on Workers)
- Ebook storage: Private object storage (**Cloudflare R2** or **Vercel Blob**) behind token-gated streaming
- CMS approach: Astro content collections in v1

### Out of scope for v1
- subscriptions
- advanced discount engine
- automated POD provider integration
- multi-author tenancy
- DRM
- customer passwords or OAuth providers (magic links only)

### In scope operational extras
- paperback interest waitlist
- self-hosted fonts and optimized cover images
- magic-link studio admin (`/admin`) with sign-in audit trail
- customer ebook library (`/library`) and download link reissue
- gated ebook upload to R2 or Blob (token-only delivery; never publish raw storage URLs)

## Architecture summary

### Static-first pages
These are pre-rendered wherever possible:

- home (`/`)
- books index (`/books`)
- single book pages (`/books/[slug]`)
- author page (`/about`)
- blog/journal (`/blog`, `/blog/[slug]`)
- guides (`/getting-started`, `/implementation-guide`)
- legal pages (`/privacy`, `/shipping`, `/terms`)
- contact (`/contact`)
- checkout result and waitlist confirmation pages (`/success`, `/cancel`, `/interest-recorded`)

### Server routes
These run on-demand via the host runtime (Cloudflare Workers or Vercel):

- `POST /api/create-checkout-session`
- `POST /api/stripe-webhook`
- `GET /download/[token]`
- `POST /api/waitlist`
- `POST /api/auth/request`
- `GET /api/auth/verify` (redirects to `/login/confirm`; does not consume)
- `POST /api/auth/verify`
- `POST /api/auth/logout`
- `POST /api/library/reissue`
- `POST /api/admin/upload`

Server-rendered pages: `/login`, `/login/confirm`, `/library`, `/admin`.

## Commerce model

### Product types
- physical
- digital
- bundle
- preorder (optional later)
- signed edition (optional later)

### Checkout rules
- Stripe Checkout only
- shipping address collected only when cart includes a physical item, including a physical item inside a bundle
- ebook-only orders skip shipping
- each checkout session must be created fresh
- internal order reference must be attached via metadata or client reference id
- `manual-stock` caps the line quantity at `stockCount`; a count of `0` blocks checkout
- repeated slugs merge before the cap, so split lines cannot exceed stock
- a bundle is limited by its own stock and by the stock of every product in `bundleItems`
- an order is rejected when its lines and bundles together exceed a limited edition's count
- digital products and bundles are one per order

### Fulfilment rules
- physical orders: manual or semi-manual fulfilment after successful payment
- ebook orders: automatic entitlement + secure download link
- bundle orders: both paths run together, with one entitlement per digital file in `bundleItems`
- checkout snapshots each line's download file keys into the Stripe session metadata (`fileSnapshot: v1` plus `files_<line>_<part>`); the webhook grants exactly those files, so editing a bundle's contents or a product's file between payment and fulfilment (or a retry) cannot change or shrink what was sold
- limitation: the snapshot covers files, not the purchased product itself. If a purchased product is deleted from the catalogue before its webhook runs, the line cannot be mapped and the webhook fails (Stripe retries) without storing the order. Mark a product `active: false` instead of deleting it while orders may be in flight

## Operational flow

### Physical order
1. Customer lands on product page.
2. Clicks buy.
3. Front end posts selected product payload to `/api/create-checkout-session`.
4. Server validates product ids and prices against internal catalogue.
5. Server creates Stripe Checkout Session.
6. Customer pays on Stripe hosted checkout.
7. Stripe sends `checkout.session.completed` to webhook endpoint.
8. Webhook verifies signature asynchronously (`constructEventAsync`).
9. Order record is stored.
10. Confirmation email is sent.
11. Admin fulfils physical order manually.

### Ebook order
1. Same checkout flow.
2. Webhook stores paid order.
3. System creates download entitlement and token.
4. Confirmation email includes secure download link.
5. Download route validates token, entitlement, expiry, and download cap.
6. File is streamed from private object storage (R2 or Blob) through `/download/[token]` as an attachment. Storage URLs are never sent to the browser.

## Data model overview

### Core entities
- `authors`
- `books`
- `products`
- `orders`
- `order_items`
- `download_entitlements`
- `download_tokens`
- `fulfilment_events`
- `webhook_events`
- `waitlist_signups`
- `magic_link_tokens`
- `sessions`
- `rate_limit_buckets`
- `ebook_uploads`
- `admin_auth_events`

### Minimum order fields
- internal order id
- public order reference
- stripe checkout session id
- stripe payment intent id if available
- customer email
- customer name if available
- shipping address object
- currency
- total amount
- line items snapshot
- fulfilment status
- payment status
- created at
- updated at

## Recommended repo conventions

### Content source of truth
Books and product metadata live in Astro content collections.
Stripe price ids live in `src/content/products/*.md` frontmatter and are validated server-side.

### Environment variables & bindings
Use your host's environment/secret management (Cloudflare Workers Secrets + `cloudflare.config.ts` bindings, or Vercel Environment Variables) for:

- Stripe secret key (`STRIPE_SECRET_KEY`)
- Stripe webhook secret (`STRIPE_WEBHOOK_SECRET`)
- Database connection (`HYPERDRIVE` binding on Cloudflare Workers, or `POSTGRES_URL` / `POSTGRES_PRISMA_URL` / `POSTGRES_URL_NON_POOLING` on Vercel)
- Private object storage (`EBOOKS_BUCKET` R2 binding on Cloudflare Workers, or `BLOB_READ_WRITE_TOKEN` on Vercel)
- Email service credentials (`RESEND_API_KEY`, `ORDER_FROM_EMAIL`, `ADMIN_NOTIFICATION_EMAIL`)
- Server HMAC secret (`CLIENT_KEY_HASH_SECRET`)
- Admin allowlist (`ADMIN_EMAILS`)
- Base site URL (`SITE_URL`)

Never hardcode secrets in the repo.

## Security rules

- verify Stripe webhook signatures
- validate product ids server-side
- never trust price data from client
- tokenise digital downloads (store SHA-256 hashes, never raw tokens)
- store ebook files outside the public repo in R2 or Blob; never put storage URLs in pages or email
- same-origin checks on mutating form POSTs
- honeypot + normalised email on waitlist and magic-link request
- client IPs stored as keyed HMAC-SHA256 (never raw); Postgres rate limits that fail closed
- no account enumeration on `/login` (unknown emails get the same response)
- magic-link admin allowlist (`ADMIN_EMAILS`), re-checked on every request; sessions HttpOnly, SameSite=Lax, 7-day TTL
- rate-limit download, waitlist, magic-link, reissue, and upload endpoints
- log webhook failures, failed download attempts, and admin sign-in events (`admin_auth_events`)

## Performance targets

- mobile-first
- minimal client JavaScript
- Astro islands only where genuinely needed
- product pages should remain mostly static
- images optimised and responsive
- Core Web Vitals friendly
- aim for Lighthouse 95+

## Accessibility rules

- semantic HTML first
- visible focus states
- keyboard reachable checkout CTA flow
- colour contrast AA minimum
- descriptive alt text for book covers and media
- no critical action hidden behind hover only

## Deployment model

### Branching
- `main` -> production
- `develop` -> preview/staging optional

### Hosting per author site
- one site/project per author (Cloudflare Worker or Vercel project)
- one custom domain per author site
- environment variables and secrets managed per project
- preview deployments enabled for QA
- **Commercial licensing note:** Vercel Hobby prohibits commercial sales (upgrade to Vercel Pro for live sales on Vercel); Cloudflare Workers Free permits commercial sales.

## Refusal rules for future iterations

Do not let project scope drift into these without explicit architecture review:

- full CRM-style author dashboards (thin studio upload/waitlist is in scope)
- customer account dashboards beyond the ebook library
- cross-author platform logic
- complex inventory sync
- global tax edge cases by territory
- automatic POD orchestration
- affiliate systems
- subscriptions or memberships
