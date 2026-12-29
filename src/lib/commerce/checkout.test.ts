import { createCatalog, maxQuantityFor, type CatalogProduct } from "./catalog.ts";
import { resolveCheckoutItems, type CheckoutRequestItem } from "./checkout.ts";

function assertEqual(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) {
    throw new Error(`Assertion failed for ${message}: expected ${String(expected)}, got ${String(actual)}`);
  }
}

function assertThrows(fn: () => unknown, pattern: RegExp, message: string) {
  try {
    fn();
  } catch (error) {
    const text = error instanceof Error ? error.message : String(error);

    if (!pattern.test(text)) {
      throw new Error(`Assertion failed for ${message}: message "${text}" did not match ${pattern}`);
    }

    return;
  }

  throw new Error(`Assertion failed for ${message}: no error was thrown`);
}

function makeProduct(
  input: Partial<CatalogProduct["data"]> & { slug: string }
): CatalogProduct {
  return {
    data: {
      title: input.slug,
      productType: "physical",
      price: 10,
      stripePriceId: "price_test",
      stockMode: "unlimited",
      bundleItems: [],
      ...input
    }
  };
}

export async function runTests() {
  const ebook = makeProduct({
    slug: "ebook",
    title: "Ebook",
    productType: "digital",
    ebookFileKey: "ebooks/ebook.epub"
  });
  const hardcover = makeProduct({ slug: "hardcover", title: "Hardcover" });
  const signed = makeProduct({
    slug: "signed",
    title: "Signed",
    stockMode: "manual-stock",
    stockCount: 3
  });
  const soldOut = makeProduct({
    slug: "sold-out",
    title: "Sold out",
    stockMode: "manual-stock",
    stockCount: 0
  });
  const comingSoon = makeProduct({
    slug: "coming-soon",
    title: "Coming soon",
    comingSoonLabel: "Soon"
  });
  const bundle = makeProduct({
    slug: "bundle",
    title: "Bundle",
    productType: "bundle",
    bundleItems: ["hardcover", "ebook"]
  });
  const brokenBundle = makeProduct({
    slug: "broken-bundle",
    title: "Broken bundle",
    productType: "bundle",
    bundleItems: ["missing"]
  });
  const shared = makeProduct({
    slug: "shared",
    title: "Shared limited edition",
    stockMode: "manual-stock",
    stockCount: 1
  });
  const bundleA = makeProduct({
    slug: "bundle-a",
    title: "Bundle A",
    productType: "bundle",
    bundleItems: ["shared"]
  });
  const bundleB = makeProduct({
    slug: "bundle-b",
    title: "Bundle B",
    productType: "bundle",
    bundleItems: ["shared"]
  });

  const catalog = createCatalog([
    ebook,
    hardcover,
    signed,
    soldOut,
    comingSoon,
    bundle,
    brokenBundle,
    shared,
    bundleA,
    bundleB
  ]);

  const capped = resolveCheckoutItems(catalog, [{ slug: "signed", quantity: 99 }]);
  assertEqual(capped.length, 1, "one line item");
  assertEqual(capped[0].product.data.slug, "signed", "product resolved by slug");
  assertEqual(capped[0].quantity, 3, "stock caps quantity");

  assertEqual(
    resolveCheckoutItems(catalog, [{ slug: "ebook", quantity: 5 }])[0].quantity,
    1,
    "digital is one per order"
  );
  assertEqual(
    resolveCheckoutItems(catalog, [{ slug: "bundle", quantity: 5 }])[0].quantity,
    1,
    "bundle is one per order"
  );
  assertEqual(
    resolveCheckoutItems(catalog, [{ slug: "signed", quantity: 0 }])[0].quantity,
    1,
    "invalid quantity falls back to one"
  );
  assertEqual(
    resolveCheckoutItems(catalog, [{ slug: "signed", quantity: "nope" as unknown as number }])[0]
      .quantity,
    1,
    "non-numeric quantity falls back to one"
  );

  assertThrows(
    () => resolveCheckoutItems(catalog, []),
    /At least one item/,
    "empty checkout is rejected"
  );
  assertThrows(
    () => resolveCheckoutItems(catalog, [{ slug: "missing" }]),
    /Unknown product/,
    "unknown slug is rejected"
  );
  assertThrows(
    () => resolveCheckoutItems(catalog, [{ slug: "sold-out" }]),
    /sold out/,
    "zero stock is rejected"
  );
  assertThrows(
    () => resolveCheckoutItems(catalog, [{ slug: "coming-soon" }]),
    /not available/,
    "coming-soon product is rejected"
  );
  assertThrows(
    () => resolveCheckoutItems(catalog, [{ slug: "broken-bundle" }]),
    /unavailable items/,
    "bundle with a missing component is rejected"
  );

  const merged = resolveCheckoutItems(catalog, [
    { slug: "signed", quantity: 2 },
    { slug: "signed", quantity: 2 }
  ]);
  assertEqual(merged.length, 1, "repeated slugs merge into one line");
  assertEqual(merged[0].quantity, 3, "repeated lines cannot exceed stock");
  assertEqual(
    resolveCheckoutItems(catalog, [{ slug: "bundle" }, { slug: "bundle" }]).length,
    1,
    "repeated bundles merge into one line"
  );

  assertThrows(
    () => resolveCheckoutItems(catalog, [{ slug: "bundle-a" }, { slug: "bundle-b" }]),
    /Not enough stock/,
    "two bundles cannot oversell a shared limited edition"
  );
  assertThrows(
    () => resolveCheckoutItems(catalog, [{ slug: "shared" }, { slug: "bundle-a" }]),
    /Not enough stock/,
    "a direct line and a bundle cannot oversell the same edition"
  );

  const nestedBundle = makeProduct({
    slug: "nested-bundle",
    productType: "bundle",
    bundleItems: ["bundle-a", "bundle-b"]
  });
  for (const stockCount of [1, 2]) {
    const stocked = createCatalog([
      makeProduct({ ...shared.data, stockCount }),
      bundleA,
      bundleB,
      nestedBundle
    ]);
    const items = [{ slug: "nested-bundle" }];
    assertEqual(maxQuantityFor(nestedBundle, stocked), stockCount - 1, "bundle counts both branches");
    if (stockCount === 1) {
      assertThrows(() => resolveCheckoutItems(stocked, items), /sold out/, "bundle needs two copies");
    } else {
      assertEqual(resolveCheckoutItems(stocked, items)[0].quantity, 1, "two copies are enough");
    }
  }

  for (const stockCount of [0, 1]) {
    const preorder = makeProduct({ ...shared.data, stockCount, isPreorder: true });
    const preorders = createCatalog([preorder, bundleA]);
    assertEqual(maxQuantityFor(preorder, preorders), 99, "physical preorder bypasses manual stock");
    assertEqual(maxQuantityFor(bundleA, preorders), 1, "preorder component remains available");
    const resolved = resolveCheckoutItems(preorders, [
      { slug: "shared", quantity: 2 },
      { slug: "bundle-a" }
    ]);
    assertEqual(resolved[0].quantity, 2, "checkout accepts preorder quantity above stock");
    assertEqual(resolved[1].quantity, 1, "checkout accepts a bundle with a preorder component");
  }

  const line: CheckoutRequestItem = { slug: "hardcover" };
  assertEqual(resolveCheckoutItems(catalog, [line])[0].quantity, 1, "default quantity");
}

await runTests();
console.log("commerce checkout tests passed");
