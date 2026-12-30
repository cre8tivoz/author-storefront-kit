import assert from "node:assert/strict";
import { createCatalog } from "../lib/commerce/catalog.ts";
import { summarizeProductsForBook } from "./series.ts";

function makeProduct(overrides: Partial<{
  slug: string;
  title: string;
  linkedBookSlug: string;
  productType: "physical" | "digital" | "bundle";
  price: number;
  currency: string;
  stripePriceId: string;
  stockMode: "unlimited" | "manual-stock" | "preorder";
  stockCount: number;
  comingSoonLabel: string;
  isPreorder: boolean;
  active: boolean;
  bundleItems: string[];
  ebookFileKey: string;
}>) {
  return {
    data: {
      slug: "book-edition",
      title: "Book Edition",
      linkedBookSlug: "tidal-essay",
      productType: "physical" as const,
      price: 38,
      currency: "AUD",
      stripePriceId: "price_test",
      stockMode: "unlimited" as const,
      active: true,
      ...overrides
    }
  };
}

// Excludes coming-soon edition ($32) and advertises cheapest purchasable edition ($38)
{
  const paperback = makeProduct({
    slug: "tidal-essay-paperback",
    price: 32,
    comingSoonLabel: "Coming soon"
  });
  const hardcover = makeProduct({
    slug: "tidal-essay-hardcover",
    price: 38
  });
  const bundle = makeProduct({
    slug: "tidal-essay-bundle",
    productType: "bundle",
    price: 52,
    bundleItems: ["tidal-essay-hardcover"]
  });
  const products = [paperback, hardcover, bundle];
  const catalog = createCatalog(products);
  const summary = summarizeProductsForBook(products, catalog);

  assert.equal(summary.editionCount, 3);
  assert.equal(summary.lowestPrice, 38);
  assert.equal(summary.currency, "AUD");
}

// Excludes sold-out manual-stock editions and bundles whose component is unavailable
{
  const soldOut = makeProduct({
    slug: "signed-edition",
    price: 15,
    stockMode: "manual-stock",
    stockCount: 0
  });
  const brokenBundle = makeProduct({
    slug: "collector-bundle",
    productType: "bundle",
    price: 20,
    bundleItems: ["signed-edition"]
  });
  const available = makeProduct({
    slug: "ebook-edition",
    productType: "digital",
    price: 24,
    ebookFileKey: "ebooks/sample.epub"
  });
  const products = [soldOut, brokenBundle, available];
  const catalog = createCatalog(products);
  const summary = summarizeProductsForBook(products, catalog);

  assert.equal(summary.lowestPrice, 24);
}

// Omits lowestPrice when no edition is purchasable
{
  const comingSoon = makeProduct({
    slug: "soon-paperback",
    price: 28,
    comingSoonLabel: "Spring release"
  });
  const soldOut = makeProduct({
    slug: "soldout-hardcover",
    price: 40,
    stockMode: "manual-stock",
    stockCount: 0
  });
  const products = [comingSoon, soldOut];
  const catalog = createCatalog(products);
  const summary = summarizeProductsForBook(products, catalog);

  assert.equal(summary.editionCount, 2);
  assert.equal(summary.lowestPrice, undefined);
}

console.log("series summary tests passed");
