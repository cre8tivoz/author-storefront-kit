# Author Storefront Kit

A free, open-source direct-sales storefront for self-published indie authors (and the developers helping them) who want to sell ebooks, paperbacks, signed editions, and bundles directly to readers — without paying Gumroad cuts or monthly Shopify fees. Licensed under the [MIT License](LICENSE).

**Live Demo:** [jaques-booksite.vercel.app](https://jaques-booksite.vercel.app) — a live preview featuring the fictional **Maeve Hart** catalogue and the three built-in visual themes (`literary`, `noir`, and `minimal`).

> **Important: Hosting & Commercial Use Disclaimer**
>
> This template was originally built with **Vercel** in mind. You can test or demo it on Vercel's free Hobby plan, **but Vercel's Hobby plan terms strictly prohibit commercial use — if you sell books on Vercel, you must upgrade to Vercel Pro.**
>
> If you want to host a live commercial store on a free tier, deploy to **Cloudflare Workers** instead. Cloudflare's free plan permits commercial use and includes generous free allowances for **Workers**, **Hyperdrive**, and **10 GB/month of R2 storage** (note that Cloudflare R2 requires a payment method on file to activate, even when you stay within the $0 free tier).

## What's included

- **Author & book catalogue** — Astro content collections for books, series grouping, physical editions, ebooks, bundles, and manual signed-edition stock limits (`manual-stock`).
- **Stripe Checkout + idempotent webhooks** — Hosted Stripe Checkout collects shipping addresses only when physical items are in the cart. Webhook verification uses `constructEventAsync`, so it runs identically on both Cloudflare Workers and Vercel.
- **Private ebook delivery** — Upload PDF or EPUB files (up to 40 MB) from `/admin`. Files are checked by magic bytes, stored outside the public repo in private object storage (Cloudflare R2 or Vercel Blob), and streamed only through `/download/[token]` with SHA-256 hashed tokens and download caps.
- **Magic-link reader library & Studio admin** — Readers sign in at `/login` to access past purchases and request fresh download links at `/library`. Authors/operators upload ebooks at `/admin`. Links expire after 15 minutes and are consumed on form POST so email scanners cannot burn them.
- **Paperback interest waitlist** — Coming-soon editions render a waitlist form backed by Postgres, same-origin checks, honeypot filtering, HMAC-hashed IPs, and rate limits.
- **3 mobile-first themes** — Switch between `literary`, `noir`, and `minimal` with zero-flash persistence and shareable preview links (`/?theme=literary`, `/?theme=noir`, `/?theme=minimal`), or lock one theme for production.
- **SEO & structured data** — Canonical metadata, Open Graph cards, JSON-LD book/author schema, dynamic XML sitemap, and `robots.txt`.

## Choose your host

This storefront is for **one author, one domain, and one Stripe account per site**. Pick whichever hosting platform fits your budget and workflow:

### Option A: Cloudflare Workers (Free commercial tier)

Recommended if you want to run a live commercial bookstore with $0 monthly hosting fees:

- **Compute & GitHub auto-deploy:** Deploy via `npm run deploy:cloudflare` (`cf deploy`) or Cloudflare Workers Builds (build command `npm run build:cloudflare`, deploy command `npx cf deploy`).
- **Private ebook storage:** Cloudflare R2 bound as `EBOOKS_BUCKET` (10 GB/month free; payment method required on file to activate R2).
- **Database:** Free Postgres from [Neon](https://neon.com) or [Supabase](https://supabase.com), connected through Cloudflare **Hyperdrive** (`HYPERDRIVE` binding) for low-latency connection pooling.
- **Email & payments:** [Resend](https://resend.com) for order confirmations, download links, and magic-link emails; [Stripe](https://stripe.com) for Checkout and webhooks.

### Option B: Vercel (Hobby for demos / Pro for live sales)

Great if you already use Vercel or want one-click Marketplace provisioning (remembering **Vercel Pro is required for commercial book sales**):

- **Compute & GitHub auto-deploy:** Default Astro Vercel build (`npm run build`).
- **Private ebook storage:** Private Vercel Blob store (`BLOB_READ_WRITE_TOKEN`).
- **Database:** Postgres-compatible database such as Neon via Vercel Marketplace (`POSTGRES_URL`, `POSTGRES_PRISMA_URL`, `POSTGRES_URL_NON_POOLING`).
- **Email & payments:** Resend and Stripe.

## Customizing for your books

Clone this repository once per author site. Most brand and catalogue edits live in these files:

| File | What to change |
|------|----------------|
| `src/data/site.ts` | Author/storefront name, tagline, trust lines, highlights, start-here book, `orderPrefix` |
| `src/data/themes.ts` | Colour and typography presets (leave as-is unless adding a new palette) |
| `src/data/navigation.ts` | Reader navigation + optional operator links (`Getting started`, `Implementation guide`, `Studio`) |
| `src/data/legal.ts` | Footer legal links (update `privacy.astro`, `shipping.astro`, and `terms.astro` for your business) |
| `src/data/series.ts` | Optional `manualSeriesOrder` |
| `src/content/authors/*.md` | Author frontmatter and bio |
| `src/content/books/*.md` | Book records, blurbs, formats, and metadata |
| `src/content/products/*.md` | Sellable SKUs, prices, Stripe price IDs, stock counts, and `ebookFileKey` |
| `src/content/posts/*.md` | Optional static journal posts |
| `src/assets/covers/` & `src/assets/portraits/` | High-resolution book covers (800 x 1200 px) and author portrait |
| `public/og/*` | Social share card `.jpg` images (and SVG fallbacks) |
| `astro.config.mjs` | Production `site:` URL |

### Theme switching

Three palettes ship in one codebase:

- **Literary** — warm paper, espresso ink, clay accent (`/?theme=literary`)
- **Noir** — dark charcoal, crisp bone type, crimson accent (`/?theme=noir`)
- **Minimal** — off-white, slate charcoal, olive accent (`/?theme=minimal`)

When `PUBLIC_SHOW_THEME_SWITCHER=true`, a mobile-friendly picker sits at the bottom of the screen. For a live author storefront, hide the picker and lock your chosen palette:

```bash
PUBLIC_SHOW_THEME_SWITCHER=false
PUBLIC_SITE_THEME=literary
```

### Launch checklist for a new author site

1. Clone or copy this repository and install dependencies (`npm install`).
2. Update `src/data/site.ts` (`name`, `contactEmail`, `orderPrefix`, `trust`, `highlights`, `startHere`) and `src/content/authors/maeve-hart.md` (and update author name references in `src/content/books/` and `src/content/posts/`).
3. Replace books, products, covers (`src/assets/covers/`, `src/lib/images/covers.ts`, `public/og/`), and legal copy (`src/pages/privacy.astro`, `shipping.astro`, `terms.astro`).
4. Set `SITE_URL` in your environment and `site:` in `astro.config.mjs` to your real domain (Stripe Checkout success/cancel URLs and magic links rely on `SITE_URL`).
5. Set `PUBLIC_SITE_THEME`, `PUBLIC_SHOW_THEME_SWITCHER=false`, `PUBLIC_KIT_DEMO_MODE=false`, and remove `operatorNavigation` in `src/data/navigation.ts` if you do not want guide/studio links in the footer.
6. Run `npm run check`, `npm run test`, and either `npm run build:cloudflare` (Cloudflare Workers) or `npm run build` (Vercel).
7. Provision Postgres + object storage (R2 + Hyperdrive on Cloudflare, or Neon + Blob on Vercel), apply the SQL migrations (`npm run db:migrate`), configure Stripe price IDs and webhooks, and upload your ebook files in `/admin`.

## Local development

```bash
npm install
cp .env.example .env
# Set SITE_URL=http://localhost:4321 in .env
npm run dev
```

Run typechecking, unit tests, and production builds:

```bash
npm run check
npm run test
npm run build              # Vercel target
npm run build:cloudflare   # Cloudflare Workers target
npm run deploy:cloudflare  # Build and deploy to Cloudflare Workers (cf deploy)
```

The storefront renders locally even without Stripe, Postgres, storage, or Resend credentials so you can design and edit content immediately.

## Environment variables summary

See `.env.example` for the full template.

**Core (both hosts):**

- `SITE_URL` — Public site origin (e.g. `https://yourbooks.com` in production, `http://localhost:4321` locally)
- `STRIPE_SECRET_KEY` — Stripe secret key (`sk_test_...` or `sk_live_...`)
- `STRIPE_WEBHOOK_SECRET` — Stripe webhook signing secret (`whsec_...`)
- `CLIENT_KEY_HASH_SECRET` — Server-only HMAC key (`openssl rand -hex 32`) for rate limits, waitlist IP hashes, and audit logs
- `RESEND_API_KEY` — Resend API key for transactional emails
- `ORDER_FROM_EMAIL` — Verified sender email address
- `ADMIN_NOTIFICATION_EMAIL` — Address notified on physical orders, waitlist signups, and failed async payments
- `ADMIN_EMAILS` — Comma-separated allowlist of emails permitted to sign in to `/admin`

**Host-specific storage & database:**

- **Cloudflare Workers:** Configure the `HYPERDRIVE` (Postgres) and `EBOOKS_BUCKET` (R2) bindings in `cloudflare.config.ts` and the Cloudflare dashboard; set secrets in the Cloudflare dashboard or via `cf` (`cf deploy --secrets-file`) / `npx wrangler secret put <NAME> --name <WORKER_NAME>`.
- **Vercel:** Set `POSTGRES_URL`, `POSTGRES_PRISMA_URL`, `POSTGRES_URL_NON_POOLING`, and `BLOB_READ_WRITE_TOKEN` (private Blob store).

**Optional / display:**

- `SITE_NAME`, `PUBLIC_SITE_CURRENCY` (e.g. `AUD`, `USD`), `DOWNLOAD_TOKEN_TTL_HOURS` (`72`), `DOWNLOAD_MAX_ATTEMPTS` (`5`)
- `PUBLIC_SITE_THEME` (`literary` | `noir` | `minimal`), `PUBLIC_SHOW_THEME_SWITCHER` (`false` in production)
- `PUBLIC_KIT_DEMO_MODE` (`false` or unset in production — never leave `true` on a live store)

## SQL migrations

Apply all five numbered files in `sql/` in order before enabling live checkout or sign-in:

```bash
npm run db:migrate
```

`npm run db:migrate` reads `.env.local` or `.env` and uses `POSTGRES_URL_NON_POOLING` (preferred for DDL) or `POSTGRES_URL` directly against your Postgres database (Neon, Supabase, etc.). See [`sql/README.md`](sql/README.md) and [`docs/08-operations.md`](docs/08-operations.md) for safe upgrade instructions on live databases.

## Stripe CLI local webhook testing

Test the full checkout and ebook entitlement flow locally:

```bash
npm run dev
stripe listen --forward-to localhost:4321/api/stripe-webhook
```

Copy the `whsec_...` signing secret printed by the Stripe CLI into `STRIPE_WEBHOOK_SECRET` in `.env`.

## Documentation & license

- [`docs/01-master-tech-spec.md`](docs/01-master-tech-spec.md) — Architecture, commerce rules, security invariants
- [`docs/02-content-schema.md`](docs/02-content-schema.md) — Content collections & SQL schema overview
- [`docs/03-design-tokens.md`](docs/03-design-tokens.md) — CSS design token reference
- [`docs/04-repo-map.md`](docs/04-repo-map.md) — Repository layout
- [`docs/06-content-matrix.md`](docs/06-content-matrix.md) — Reader vs. operator copy guidelines
- [`docs/07-skins.md`](docs/07-skins.md) — Built-in themes (`literary`, `noir`, `minimal`)
- [`docs/08-operations.md`](docs/08-operations.md) — Cloudflare Workers & Vercel deployment, SQL migrations, Stripe, auth, and uploads
- [`sql/README.md`](sql/README.md) — Database schema and migration notes
- [`CONTRIBUTING.md`](CONTRIBUTING.md) — Contributor workflow and build checks
- [`LICENSE`](LICENSE) — MIT License
