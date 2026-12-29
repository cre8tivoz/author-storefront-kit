# Contributing

This is a single-author storefront kit: one author per site, one shop per site. Changes should keep it
cloneable for a new author without editing anything outside the documented files.

## Local setup

Requires Node 22.23.4 or newer (the CI workflow uses Node 24).

```bash
npm ci
cp .env.example .env   # set SITE_URL to your local origin, e.g. http://localhost:4321
npm run dev
```

The storefront renders without Stripe, database, storage, or email credentials. Checkout, waitlist,
sign-in, and downloads need those values — see `.env.example` and `docs/08-operations.md`.

## Before you open a pull request

Run all checks and both host builds:

```bash
npm run check             # astro check && tsc --noEmit
npm run test              # security & commerce unit tests
npm run build             # Vercel target build
npm run build:cloudflare  # Cloudflare Workers target build
```

`npm run check` should report no errors. Keep it free of hints too: the content schema uses Zod 4's
top-level `z.url()` / `z.email()` rather than the deprecated string methods.

## What to change for content

| Change | File |
|--------|------|
| Brand name, tagline, site contact email, trust lines | `src/data/site.ts` |
| Author name and author contact email | `src/content/authors/maeve-hart.md` |
| Books, products, author bio, journal posts | `src/content/` |
| Footer legal links | `src/data/legal.ts` |
| Public cover art and social cards | `public/og/` |
| Bundled homepage book covers (portrait JPEGs, 800 × 1200 px) | `src/assets/covers/`; map each cover by book slug in `src/lib/images/covers.ts` |
| Production hostname | `astro.config.mjs` (`site:`) |

When changing the author name and contact email, update both `src/data/site.ts` and
`src/content/authors/maeve-hart.md`, then search `src/content/` for the old name. Book entries carry it in
their `seoTitle` (for example, `Harbour Letters by Maeve Hart`) and in `longDescription` body copy, and
`src/content/posts/` carries it in post `seoDescription` fields. Read the name from the site config or
author record in components and page copy instead of hardcoding it.

## Content rules

- Never invent reviews, awards, festivals, press mentions, or blurbs attributed to real people or
  publications. The demo books carry no testimonials for exactly this reason.
- Trust lines are reader-facing. Never mention Stripe, webhooks, R2, Blob, Cloudflare, Vercel, or database
  tables outside the implementation guide.
- Demo content must not use a real person's contact details. Placeholder addresses live on
  `example.com`.
- Legal pages are starting templates. Adapt them for the author and say plainly that they need review;
  do not present them as settled legal advice.

## Security invariants

Do not regress these. They are documented in `docs/08-operations.md`:

- money and entitlements are granted only from a verified payment event, never from a redirect
- download and sign-in tokens are single-use where specified, hashed at rest, and expire
- session cookies stay `HttpOnly`, `SameSite=Lax`, and `Secure` on HTTPS; logging out revokes every live session for that email
- public form endpoints keep the same-origin check, honeypot, and rate limits
- stored file URLs never appear in pages or email; readers go through the token-gated route

## Pull requests

Keep a pull request to one reviewable concern. Say which pages or routes it touches, and note any change
that alters behaviour for every page (title composition, headers, redirects). If you could not run a check
locally, say so in the description rather than leaving it implied.
