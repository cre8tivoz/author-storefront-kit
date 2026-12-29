# Repo map

## Structure

```txt
/
├─ public/
│  ├─ .assetsignore
│  ├─ favicon.svg
│  ├─ llms.txt
│  └─ og/
├─ scripts/
│  ├─ check-storage-env.mjs
│  ├─ db-migrate.mjs
│  ├─ load-env.mjs
│  ├─ provision-kit-storage.sh
│  ├─ seed-demo-ebooks.mjs
│  └─ seed-demo-reader.mjs
├─ src/
│  ├─ assets/
│  │  ├─ covers/
│  │  └─ portraits/
│  ├─ components/
│  │  ├─ layout/
│  │  ├─ navigation/
│  │  ├─ footer/
│  │  ├─ product/
│  │  ├─ editorial/
│  │  ├─ forms/
│  │  ├─ seo/
│  │  ├─ site/
│  │  └─ ui/
│  ├─ content/
│  │  ├─ authors/
│  │  ├─ books/
│  │  ├─ products/
│  │  └─ posts/
│  ├─ data/
│  │  ├─ site.ts
│  │  ├─ themes.ts
│  │  ├─ navigation.ts
│  │  ├─ series.ts
│  │  └─ legal.ts
│  ├─ layouts/
│  │  ├─ BaseLayout.astro
│  │  ├─ PageLayout.astro
│  │  ├─ BookLayout.astro
│  │  └─ PostLayout.astro
│  ├─ lib/
│  │  ├─ platform/
│  │  │  └─ runtime.ts
│  │  ├─ storage/
│  │  │  └─ ebooks.ts
│  │  ├─ commerce/
│  │  │  ├─ catalog.ts
│  │  │  └─ checkout.ts
│  │  ├─ stripe/
│  │  │  ├─ createCheckoutSession.ts
│  │  │  ├─ verifyWebhook.ts
│  │  │  └─ mapLineItems.ts
│  │  ├─ db/
│  │  │  ├─ client.ts
│  │  │  ├─ orders.ts
│  │  │  ├─ downloads.ts
│  │  │  ├─ waitlist.ts
│  │  │  ├─ library.ts
│  │  │  ├─ webhookEvents.ts
│  │  │  └─ adminAuthEvents.ts
│  │  ├─ auth/
│  │  │  ├─ demo.ts
│  │  │  └─ session.ts
│  │  ├─ security/
│  │  ├─ images/
│  │  ├─ downloads/
│  │  │  ├─ createEntitlement.ts
│  │  │  ├─ createToken.ts
│  │  │  ├─ putPrivateEbook.ts
│  │  │  └─ resolveDownload.ts
│  │  ├─ email/
│  │  │  ├─ sendEmail.ts
│  │  │  ├─ templates.ts
│  │  │  ├─ sendOrderConfirmation.ts
│  │  │  └─ sendAdminNotification.ts
│  │  ├─ seo/
│  │  └─ utils/
│  ├─ pages/
│  │  ├─ index.astro
│  │  ├─ 404.astro
│  │  ├─ books/
│  │  │  ├─ index.astro
│  │  │  └─ [slug].astro
│  │  ├─ about.astro
│  │  ├─ blog/
│  │  │  ├─ index.astro
│  │  │  └─ [slug].astro
│  │  ├─ contact.astro
│  │  ├─ getting-started.astro
│  │  ├─ implementation-guide.astro
│  │  ├─ privacy.astro
│  │  ├─ shipping.astro
│  │  ├─ terms.astro
│  │  ├─ success.astro
│  │  ├─ cancel.astro
│  │  ├─ login.astro
│  │  ├─ login/
│  │  │  └─ confirm.astro
│  │  ├─ library.astro
│  │  ├─ admin.astro
│  │  ├─ interest-recorded.astro
│  │  ├─ robots.txt.ts
│  │  ├─ download/
│  │  │  └─ [token].ts
│  │  └─ api/
│  │     ├─ create-checkout-session.ts
│  │     ├─ stripe-webhook.ts
│  │     ├─ waitlist.ts
│  │     ├─ auth/
│  │     ├─ library/
│  │     └─ admin/
│  ├─ styles/
│  │  ├─ tokens.css
│  │  └─ global.css
│  ├─ content.config.ts
│  ├─ env.d.ts
│  └─ middleware.ts
├─ sql/
│  ├─ README.md
│  ├─ 001_init_storefront.sql
│  ├─ 002_waitlist_auth_uploads.sql
│  ├─ 003_webhook_idempotency.sql
│  ├─ 004_admin_auth_events.sql
│  └─ 005_bundle_entitlements.sql
├─ docs/
├─ tests/
├─ astro.config.mjs
├─ cloudflare.config.ts
├─ package.json
├─ tsconfig.json
├─ LICENSE
├─ SECURITY.md
├─ CONTRIBUTING.md
├─ .env.example
├─ .gitignore
└─ README.md
```

## Notes

### `src/content/`
Compile-time content source.
Each author site can be managed through markdown content files validated by Astro schemas.

### `src/lib/platform/` & `src/lib/storage/`
Runtime bindings (`runtime.ts`) and private ebook storage adapters (`ebooks.ts`) that bridge Cloudflare Workers (`EBOOKS_BUCKET` R2 + `HYPERDRIVE`) and Vercel (`@vercel/blob` + Postgres).

### `src/lib/stripe/`
All Stripe logic stays here.
Do not scatter payment logic across components.

### `src/pages/api/`
Thin route handlers only.
Business logic belongs in `src/lib/`.

### `src/styles/tokens.css`
Single source of truth for design tokens.
Brand reskinning starts here.

### `cloudflare.config.ts` & `public/.assetsignore`
Cloudflare Workers configuration (R2 bucket and Hyperdrive bindings) and static asset exclusion rules.

### `.env.example`
Must include placeholders for every required environment variable.
No secrets committed.
