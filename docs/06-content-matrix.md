# Content matrix

Two voices live in this kit. Do not mix them on the same page.

1. **Reader-facing** copy is for shoppers. Home, book pages, journal, about, contact, success/cancel, and trust chips. No Stripe, webhooks, Blob, Vercel, or database talk.
2. **Operator-facing** copy is for authors and studios configuring the site. Getting Started, Implementation Guide, and `docs/`.

## Page checklist

| Page | Voice | Notes |
|------|-------|-------|
| `/` | Reader | Lead with the author and the books. Highlights come from `site.highlights`. |
| `/books` | Reader | Optional start-here callout from `site.startHere`. |
| `/books/[slug]` | Reader | Trust lines from `site.trust.book`. |
| `/about` | Reader | Author bio only. |
| `/blog` | Reader | Journal, not changelog. |
| `/contact` | Reader | Events, media, signed stock. |
| `/library` | Reader | Magic-link ebook library. |
| `/login` | Reader / studio | Same form; no account enumeration. |
| `/login/confirm` | Reader / studio | Explicit continue step before the magic link is consumed. |
| `/interest-recorded` | Reader | Waitlist thanks. |
| `/success`, `/cancel` | Reader | Calm confirmation / try-again. |
| `/admin` | Operator | Footer Studio link. Magic-link allowlist. |
| `/getting-started` | Operator | Footer only. |
| `/implementation-guide` | Operator | Footer only. |

On a production author deployment, remove `operatorNavigation` from `src/data/navigation.ts`.
