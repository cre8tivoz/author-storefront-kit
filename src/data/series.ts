import {
  maxQuantityFor,
  type Catalog,
  type CatalogProduct
} from "../lib/commerce/catalog.ts";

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
    return items.toSorted((a, b) => {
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

  return items.toSorted(
    (a, b) =>
      new Date(a.data.publicationDate).getTime() -
      new Date(b.data.publicationDate).getTime()
  );
}

export function selectPrimaryProductForBook<
  T extends { data: { linkedBookSlug: string; productType: string; active: boolean } }
>(products: T[], bookSlug?: string) {
  const matches =
    bookSlug === undefined
      ? products
      : products.filter((product) => product.data.linkedBookSlug === bookSlug);

  return (
    matches.find((product) => product.data.productType === "digital" && product.data.active) ??
    matches.find((product) => product.data.productType === "bundle" && product.data.active) ??
    matches.find((product) => product.data.active) ??
    matches.find((product) => product.data.productType === "digital") ??
    matches[0]
  );
}

export function summarizeProductsForBook<
  T extends CatalogProduct & {
    data: { linkedBookSlug: string; active: boolean; currency: string };
  }
>(
  products: T[],
  catalog: Catalog
): {
  primaryProduct: T | undefined;
  editionCount: number;
  lowestPrice: number | undefined;
  currency: string | undefined;
} {
  const primaryProduct = selectPrimaryProductForBook(products);
  const editionCount = products.length;
  let lowestPrice: number | undefined;
  let lowestCurrency: string | undefined;

  for (const product of products) {
    if (maxQuantityFor(product, catalog) <= 0) {
      continue;
    }

    if (lowestPrice === undefined || product.data.price < lowestPrice) {
      lowestPrice = product.data.price;
      lowestCurrency = product.data.currency;
    }
  }

  return {
    primaryProduct,
    editionCount,
    lowestPrice,
    currency: lowestCurrency ?? primaryProduct?.data.currency
  };
}
