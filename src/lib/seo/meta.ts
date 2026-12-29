import type { CollectionEntry } from "astro:content";
import { site } from "@/data/site";

const DEFAULT_OG_IMAGE = "/og/harbour-letters.jpg";

/**
 * Social crawlers (Facebook, X, LinkedIn) do not reliably render SVG cards.
 * Keep page artwork as SVG; swap the sibling JPG for og:image / twitter:image.
 */
export function toSocialCardImage(image: string): string {
  return image.replace(/\.svg(?=[?#]|$)/i, ".jpg");
}

export function resolveMetaImage(image: string, siteOrigin: URL | string | undefined): string {
  const socialImage = toSocialCardImage(image);

  if (socialImage.startsWith("http://") || socialImage.startsWith("https://")) {
    return socialImage;
  }

  if (!siteOrigin) {
    return socialImage;
  }

  return new URL(socialImage, siteOrigin).href;
}

export function buildMeta(input: {
  title?: string;
  description?: string;
  image?: string;
}) {
  return {
    title: input.title?.trim() || undefined,
    description: input.description ?? site.description,
    image: input.image ?? DEFAULT_OG_IMAGE
  };
}

/**
 * The only place the site name is appended to a page title.
 *
 * Callers pass the page's own title and nested layouts pass it through
 * untouched, so a book title or a page with its own SEO title cannot pick up
 * the brand twice. Titles that already name the author (book frontmatter
 * `seoTitle`, or the homepage) are left as written.
 */
export function composeTitle(title?: string): string {
  const pageTitle = title?.trim();

  if (!pageTitle) {
    return `${site.name} | ${site.tag}`;
  }

  if (pageTitle.toLowerCase().includes(site.name.toLowerCase())) {
    return pageTitle;
  }

  return `${pageTitle} | ${site.name}`;
}

export function bookMeta(book: CollectionEntry<"books">) {
  return buildMeta({
    title: book.data.seoTitle ?? book.data.title,
    description: book.data.seoDescription ?? book.data.blurb,
    image: book.data.coverImage
  });
}
