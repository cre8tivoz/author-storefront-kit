/**
 * Single source of truth for author brand + storefront config.
 *
 * For a new author site, this is the only file in `src/data/` you
 * must change before shipping — plus `src/data/navigation.ts`,
 * `src/data/legal.ts`, and the `src/content/` collections.
 *
 * Maeve Hart is the default demo skin for this kit.
 */

import { isSiteTheme, type SiteTheme } from "@/data/themes";
import { getOptionalEnv } from "@/lib/utils/env";

export {
  isSiteTheme,
  siteThemes,
  THEME_STORAGE_KEY,
  themeCopy,
  type SiteTheme
} from "@/data/themes";

export const site = {
  name: "Maeve Hart",
  mark: "MH",
  tag: "Literary fiction & essays",
  authorRole: "Novelist and essayist",
  description:
    "Intimate literary fiction about inheritance, migration, and the emotional weather of place. Signed editions and ebooks sold direct.",
  locale: "en-AU",
  currency: "AUD",
  region: "Australia",
  shippingOrigin: "Australia",
  contactEmail: "studio@example.com",
  orderPrefix: "MH",
  shippingCountries: ["AU", "NZ", "US", "GB"] as const,
  defaultTheme: "literary" as SiteTheme,

  primaryCta: {
    label: "Browse the collection",
    href: "/books"
  },

  secondaryCta: {
    label: "Meet the author",
    href: "/about"
  },

  /**
   * Reader-safe trust lines. Used by TrustBlock wherever shoppers see it.
   * Never mention Stripe, webhooks, Blob, Vercel, databases, or stack
   * details here — that belongs in the Implementation Guide.
   */
  trust: {
    home: [
      "Secure checkout — payment on a hosted provider",
      "Signed editions available while stock lasts",
      "Ebooks delivered by email after payment clears",
      "Packed and shipped from Australia"
    ],
    book: [
      "Secure hosted checkout",
      "Paperback · signed editions · ebook",
      "Ebook: download link emailed after payment",
      "Packed and shipped from Australia"
    ]
  },

  highlights: [
    {
      label: "The work",
      value: "Fiction & essays",
      note: "Harbour, hinterland, and family archive"
    },
    {
      label: "Format",
      value: "Ebook · Paperback · Signed",
      note: "Every title available direct"
    },
    {
      label: "Dispatch",
      value: "Australia",
      note: "Signed stock handled in studio"
    }
  ],

  startHere: {
    bookSlug: "harbour-letters",
    headline: "Start with Harbour Letters",
    body: "The current collection opens on a coastal house, a family archive, and the weather that still lives in the rooms."
  }
} as const;

export function resolveSiteTheme(value: string | undefined): SiteTheme {
  if (isSiteTheme(value)) {
    return value;
  }

  return site.defaultTheme;
}

export function shouldShowThemeSwitcher(): boolean {
  return getOptionalEnv("PUBLIC_SHOW_THEME_SWITCHER") !== "false";
}
