/**
 * Reader-facing primary navigation.
 * Shown in the site header.
 */
export const navigation = [
  { label: "Home", href: "/" },
  { label: "Books", href: "/books" },
  { label: "Author", href: "/about" },
  { label: "Journal", href: "/blog" },
  { label: "Library", href: "/library" },
  { label: "Contact", href: "/contact" }
] as const;

/**
 * Operator-facing links.
 * Shown only in the footer (for authors / studios working with the kit).
 * Remove this block entirely on a production author deployment if not needed.
 */
export const operatorNavigation = [
  { label: "Getting started", href: "/getting-started" },
  { label: "Implementation guide", href: "/implementation-guide" },
  { label: "Studio", href: "/admin" }
] as const;
