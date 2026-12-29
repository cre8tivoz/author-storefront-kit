/**
 * Generic series helpers.
 *
 * Books are ordered by `publicationDate` ascending (earliest first).
 * Override `manualSeriesOrder` with an array of slugs to lock a custom
 * reading order, or leave it empty to keep the date-based default.
 */

export const manualSeriesOrder: readonly string[] = [];

const rank = new Map<string, number>(
  manualSeriesOrder.map((slug, index) => [slug, index])
);

export function sortBooksBySeries<
  T extends { data: { slug: string; publicationDate: string } }
>(items: T[]) {
  if (manualSeriesOrder.length > 0) {
    return [...items].sort((a, b) => {
      const aRank = rank.get(a.data.slug) ?? Number.MAX_SAFE_INTEGER;
      const bRank = rank.get(b.data.slug) ?? Number.MAX_SAFE_INTEGER;

      if (aRank !== bRank) {
        return aRank - bRank;
      }

      return (
        new Date(a.data.publicationDate).getTime() -
        new Date(b.data.publicationDate).getTime()
      );
    });
  }

  return [...items].sort(
    (a, b) =>
      new Date(a.data.publicationDate).getTime() -
      new Date(b.data.publicationDate).getTime()
  );
}

export function selectPrimaryProductForBook<
  T extends { data: { linkedBookSlug: string; productType: string; active: boolean } }
>(products: T[], bookSlug: string) {
  const matches = products.filter((product) => product.data.linkedBookSlug === bookSlug);

  return (
    matches.find((product) => product.data.productType === "digital" && product.data.active) ??
    matches.find((product) => product.data.productType === "bundle" && product.data.active) ??
    matches.find((product) => product.data.active) ??
    matches.find((product) => product.data.productType === "digital") ??
    matches[0]
  );
}
