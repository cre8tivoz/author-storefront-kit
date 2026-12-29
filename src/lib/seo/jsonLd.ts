import type { CollectionEntry } from "astro:content";
import { site } from "@/data/site";
import { isSoldOut, type Catalog } from "@/lib/commerce/catalog";
import { toSocialCardImage } from "@/lib/seo/meta";

export type JsonLd = Record<string, unknown>;

const SCHEMA_CONTEXT = "https://schema.org";

/** Canonical page URLs use a trailing slash, matching the generated sitemap. */
export function absoluteSiteUrl(pathname: string, origin: string): string {
  let normalized = pathname.startsWith("/") ? pathname : `/${pathname}`;

  if (normalized !== "/" && !normalized.endsWith("/") && !/\.[a-z0-9]+$/i.test(normalized)) {
    normalized += "/";
  }

  return new URL(normalized, origin).href;
}

/** Social cards and structured data use the JPG sibling of the page SVG. */
function absoluteImage(image: string, origin: string): string {
  const socialImage = toSocialCardImage(image);

  if (socialImage.startsWith("http://") || socialImage.startsWith("https://")) {
    return socialImage;
  }

  return new URL(socialImage, origin).href;
}

export function webSiteJsonLd(origin: string): JsonLd {
  return {
    "@context": SCHEMA_CONTEXT,
    "@type": "WebSite",
    name: site.name,
    url: origin,
    description: site.description,
    inLanguage: site.locale
  };
}

export function personJsonLd(author: CollectionEntry<"authors">, origin: string): JsonLd {
  const sameAs = Object.values(author.data.socialLinks).filter(
    (url): url is string => typeof url === "string" && url.length > 0
  );

  return {
    "@context": SCHEMA_CONTEXT,
    "@type": "Person",
    name: author.data.name,
    url: absoluteSiteUrl("/about", origin),
    image: absoluteImage(author.data.headshot, origin),
    description: author.data.shortBio,
    email: author.data.contactEmail,
    jobTitle: site.authorRole,
    ...(sameAs.length > 0 ? { sameAs } : {})
  };
}

/**
 * Only publish the states the storefront actually supports. Editions that
 * collect interest are out of stock, and no rating, review or award data is
 * invented.
 */
function offerAvailability(
  product: CollectionEntry<"products">,
  catalog: Catalog
): string | undefined {
  if (product.data.comingSoonLabel) {
    return "https://schema.org/OutOfStock";
  }

  if (product.data.stockMode === "manual-stock" && product.data.stockCount === undefined) {
    return undefined;
  }

  // Check stock before the preorder flag: a preorder bundle whose components
  // have sold out cannot be bought, so it must not advertise PreOrder.
  if (isSoldOut(product, catalog)) {
    return "https://schema.org/OutOfStock";
  }

  if (product.data.isPreorder || product.data.stockMode === "preorder") {
    return "https://schema.org/PreOrder";
  }

  return "https://schema.org/InStock";
}

export function bookJsonLd(
  book: CollectionEntry<"books">,
  author: CollectionEntry<"authors">,
  products: CollectionEntry<"products">[],
  origin: string,
  catalog: Catalog
): JsonLd {
  const bookUrl = absoluteSiteUrl(`/books/${book.data.slug}`, origin);

  return {
    "@context": SCHEMA_CONTEXT,
    "@type": "Book",
    name: book.data.title,
    description: book.data.seoDescription ?? book.data.blurb,
    url: bookUrl,
    image: absoluteImage(book.data.coverImage, origin),
    author: {
      "@type": "Person",
      name: author.data.name,
      url: absoluteSiteUrl("/about", origin)
    },
    inLanguage: book.data.language,
    ...(book.data.pageCount ? { numberOfPages: book.data.pageCount } : {}),
    datePublished: book.data.publicationDate,
    ...(book.data.isbn ? { isbn: book.data.isbn } : {}),
    ...(products.length > 0
      ? {
          offers: products.map((product) => ({
            "@type": "Offer",
            name: product.data.title,
            price: product.data.price,
            priceCurrency: product.data.currency,
            availability: offerAvailability(product, catalog),
            itemCondition: "https://schema.org/NewCondition",
            url: bookUrl
          }))
        }
      : {})
  };
}
