import {
  compareAtPriceFor,
  containsPhysical,
  assertNoBundleCycles,
  assertValidCatalog,
  createCatalog,
  downloadableFiles,
  downloadsForLine,
  entitlementDisplayTitle,
  fileSnapshotMetadata,
  isSoldOut,
  readFileSnapshot,
  maxQuantityFor,
  type CatalogProduct
} from "./catalog.ts";

function assertEqual(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) {
    throw new Error(`Assertion failed for ${message}: expected ${String(expected)}, got ${String(actual)}`);
  }
}

function assertDeepEqual(actual: unknown, expected: unknown, message: string) {
  const actualJson = JSON.stringify(actual);
  const expectedJson = JSON.stringify(expected);

  if (actualJson !== expectedJson) {
    throw new Error(`Assertion failed for ${message}: expected ${expectedJson}, got ${actualJson}`);
  }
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
  const soldOutSigned = makeProduct({
    slug: "sold-out-signed",
    title: "Sold-out signed",
    stockMode: "manual-stock",
    stockCount: 0
  });
  const preorder = makeProduct({
    slug: "preorder",
    title: "Preorder",
    stockMode: "preorder",
    stockCount: 0
  });
  const bundle = makeProduct({
    slug: "bundle",
    title: "Bundle",
    productType: "bundle",
    bundleItems: ["hardcover", "ebook"]
  });
  const digitalBundle = makeProduct({
    slug: "digital-bundle",
    title: "Digital bundle",
    productType: "bundle",
    bundleItems: ["ebook"]
  });
  const bundleWithSoldOutItem = makeProduct({
    slug: "bundle-sold-out",
    title: "Bundle with sold-out item",
    productType: "bundle",
    bundleItems: ["sold-out-signed"]
  });
  const bundleWithMissingItem = makeProduct({
    slug: "bundle-missing",
    title: "Bundle with missing item",
    productType: "bundle",
    bundleItems: ["missing"]
  });
  const cyclicBundle = makeProduct({
    slug: "cycle-a",
    title: "Cycle A",
    productType: "bundle",
    bundleItems: ["cycle-b"]
  });
  const cyclicPartner = makeProduct({
    slug: "cycle-b",
    title: "Cycle B",
    productType: "bundle",
    bundleItems: ["cycle-a"]
  });

  const catalog = createCatalog([
    ebook,
    hardcover,
    signed,
    soldOutSigned,
    preorder,
    bundle,
    digitalBundle,
    bundleWithSoldOutItem,
    bundleWithMissingItem
  ]);
  // Request-time catalogues must load even with a cycle; traversal fails closed.
  const cyclicCatalog = createCatalog([...catalog.values(), cyclicBundle, cyclicPartner]);

  assertEqual(maxQuantityFor(signed, catalog), 3, "manual stock caps quantity");
  assertEqual(maxQuantityFor(soldOutSigned, catalog), 0, "zero stock sells out");
  assertEqual(maxQuantityFor(makeProduct({ slug: "plain" }), catalog), 99, "unlimited physical cap");
  assertEqual(maxQuantityFor(preorder, catalog), 99, "preorder sells without stock");
  assertEqual(maxQuantityFor(ebook, catalog), 1, "digital is one per order");
  assertEqual(maxQuantityFor(bundle, catalog), 1, "bundle is one per order");
  assertEqual(maxQuantityFor(bundleWithSoldOutItem, catalog), 0, "bundle follows component stock");
  assertEqual(maxQuantityFor(bundleWithMissingItem, catalog), 0, "bundle needs all components");
  assertEqual(maxQuantityFor(cyclicBundle, cyclicCatalog), 0, "bundle cycles fail closed");
  assertEqual(isSoldOut(bundleWithSoldOutItem, catalog), true, "sold-out bundle state");

  const comingSoon = makeProduct({ slug: "coming-soon", comingSoonLabel: "Soon" });
  assertEqual(maxQuantityFor(comingSoon, catalog), 0, "coming-soon product is not for sale");
  assertEqual(
    maxQuantityFor(
      makeProduct({ slug: "missing-count", stockMode: "manual-stock" }),
      catalog
    ),
    0,
    "manual stock without a count fails closed"
  );

  assertEqual(compareAtPriceFor(makeProduct({ slug: "deal", price: 34, compareAtPrice: 39 })), 39, "higher compare-at");
  assertEqual(
    compareAtPriceFor(makeProduct({ slug: "no-deal", price: 34, compareAtPrice: 34 })),
    undefined,
    "equal compare-at is hidden"
  );
  assertEqual(
    compareAtPriceFor(makeProduct({ slug: "below", price: 34, compareAtPrice: 30 })),
    undefined,
    "lower compare-at is hidden"
  );

  assertEqual(containsPhysical(bundle, catalog), true, "bundle with a book ships");
  assertEqual(containsPhysical(digitalBundle, catalog), false, "digital bundle skips shipping");
  assertEqual(containsPhysical(ebook, catalog), false, "ebook skips shipping");

  assertDeepEqual(
    downloadableFiles(bundle, catalog),
    [{ fileKey: "ebooks/ebook.epub", title: "Ebook" }],
    "bundle grants its digital files"
  );
  assertDeepEqual(
    downloadableFiles(ebook, catalog),
    [{ fileKey: "ebooks/ebook.epub", title: "Ebook" }],
    "digital product grants its file"
  );
  assertDeepEqual(downloadableFiles(hardcover, catalog), [], "physical product grants no file");
  assertDeepEqual(downloadableFiles(cyclicBundle, cyclicCatalog), [], "bundle cycles grant no file");

  assertThrows(
    () => assertNoBundleCycles(cyclicCatalog),
    /Bundle cycle in products: cycle-a -> cycle-b -> cycle-a/,
    "build-time check rejects bundle cycles"
  );
  assertThrows(
    () => assertNoBundleCycles(createCatalog([makeProduct({ slug: "self", productType: "bundle", bundleItems: ["self"] })])),
    /Bundle cycle/,
    "build-time check rejects a bundle containing itself"
  );
  assertNoBundleCycles(catalog);
  assertThrows(
    () => assertValidCatalog([hardcover, makeProduct({ slug: "hardcover", active: false })]),
    /Duplicate product slug: hardcover/,
    "build-time check rejects duplicate slugs"
  );
  assertThrows(
    () => assertValidCatalog([cyclicBundle, cyclicPartner]),
    /Bundle cycle/,
    "build-time check includes the cycle guard"
  );
  assertValidCatalog([...catalog.values()]);

  // Checkout snapshot: marker plus keys only for lines that grant files.
  const lineSnapshot = fileSnapshotMetadata([{ product: hardcover }, { product: bundle }, { product: ebook }], catalog);
  assertDeepEqual(
    lineSnapshot,
    { fileSnapshot: "v1", files_1_0: "ebooks/ebook.epub", files_2_0: "ebooks/ebook.epub" },
    "snapshot records files per line"
  );
  assertDeepEqual(readFileSnapshot(lineSnapshot, 0), [], "marked session: a line without keys sold no files");
  assertDeepEqual(readFileSnapshot(lineSnapshot, 1), ["ebooks/ebook.epub"], "snapshot read back");
  assertEqual(readFileSnapshot({ productSlugs: "x" }, 0), undefined, "unmarked session is legacy");
  assertEqual(readFileSnapshot(null, 0), undefined, "missing metadata is legacy");

  // A physical-only bundle that later gains a digital component grants nothing.
  const physicalBundle = makeProduct({ slug: "physical-bundle", productType: "bundle", bundleItems: ["hardcover"] });
  const soldPhysical = fileSnapshotMetadata([{ product: physicalBundle }], createCatalog([hardcover, physicalBundle]));
  const grownBundle = makeProduct({ slug: "physical-bundle", productType: "bundle", bundleItems: ["hardcover", "ebook"] });
  assertDeepEqual(
    downloadsForLine(grownBundle, createCatalog([hardcover, ebook, grownBundle]), readFileSnapshot(soldPhysical, 0)),
    [],
    "empty snapshot is not mistaken for a legacy session"
  );

  // Large file lists split across metadata values instead of failing.
  const hugeBundleFiles = Array.from({ length: 30 }, (_, index) =>
    makeProduct({
      slug: `file-${index}`,
      productType: "digital",
      ebookFileKey: `ebooks/a-rather-long-file-name-number-${index}.epub`
    })
  );
  const hugeBundle = makeProduct({
    slug: "huge",
    productType: "bundle",
    bundleItems: hugeBundleFiles.map((product) => product.data.slug)
  });
  const hugeSnapshot = fileSnapshotMetadata([{ product: hugeBundle }], createCatalog([...hugeBundleFiles, hugeBundle]));
  assertEqual(
    Object.entries(hugeSnapshot).every(([, value]) => value.length <= 500),
    true,
    "every snapshot value fits Stripe's limit"
  );
  assertEqual(Object.keys(hugeSnapshot).length > 2, true, "large snapshot spans several values");
  assertDeepEqual(
    readFileSnapshot(hugeSnapshot, 0),
    hugeBundleFiles.map((product) => product.data.ebookFileKey),
    "split snapshot reassembles every file in order"
  );

  // Fulfilment follows the snapshot even after the catalogue changes.
  const bundleTwoFiles = makeProduct({
    slug: "bundle-two",
    title: "Bundle two",
    productType: "bundle",
    bundleItems: ["ebook", "ebook-2"]
  });
  const ebook2 = makeProduct({ slug: "ebook-2", title: "Ebook 2", productType: "digital", ebookFileKey: "ebooks/two.epub" });
  const before = createCatalog([ebook, ebook2, bundleTwoFiles]);
  const snapshot = readFileSnapshot(fileSnapshotMetadata([{ product: bundleTwoFiles }], before), 0);
  const after = createCatalog([ebook, bundleTwoFiles]);
  assertDeepEqual(
    downloadsForLine(bundleTwoFiles, after, snapshot),
    [
      { fileKey: "ebooks/ebook.epub", title: "Ebook" },
      { fileKey: "ebooks/two.epub", title: "Bundle two" }
    ],
    "snapshot delivers a removed component's file"
  );
  assertDeepEqual(
    downloadsForLine(bundleTwoFiles, before, undefined),
    [],
    "pre-snapshot bundle grants no component files"
  );
  assertDeepEqual(
    downloadsForLine(
      makeProduct({ slug: "own-file-bundle", title: "Own", productType: "bundle", ebookFileKey: "ebooks/own.epub", bundleItems: ["ebook"] }),
      before,
      undefined
    ),
    [{ fileKey: "ebooks/own.epub", title: "Own" }],
    "pre-snapshot bundle keeps its own file, as before"
  );
  assertDeepEqual(downloadsForLine(ebook, before, undefined), [{ fileKey: "ebooks/ebook.epub", title: "Ebook" }], "pre-snapshot digital keeps its file");
  assertDeepEqual(downloadsForLine(hardcover, before, undefined), [], "pre-snapshot physical grants nothing");
  const hardcoverWithEbook = makeProduct({ slug: "hc-ebook", title: "Hardcover + ebook", ebookFileKey: "ebooks/hc.epub" });
  assertDeepEqual(
    downloadsForLine(hardcoverWithEbook, before, undefined),
    [{ fileKey: "ebooks/hc.epub", title: "Hardcover + ebook" }],
    "pre-snapshot physical product keeps its own file, as on main"
  );
  assertDeepEqual(
    fileSnapshotMetadata([{ product: hardcoverWithEbook }], createCatalog([hardcoverWithEbook])),
    { fileSnapshot: "v1", files_0_0: "ebooks/hc.epub" },
    "physical product with its own file is snapshotted"
  );

  assertEqual(entitlementDisplayTitle("Bundle two", "ebooks/two.epub", before), "Ebook 2", "library names bundle file by product");
  assertEqual(
    entitlementDisplayTitle("Bundle two", "ebooks/gone/two.epub?x=1", after),
    "Bundle two (two.epub)",
    "library falls back to the file name"
  );

  // Preorder bundle with a sold-out component is sold out, not a preorder.
  const preorderBundle = makeProduct({
    slug: "preorder-bundle",
    productType: "bundle",
    isPreorder: true,
    bundleItems: ["sold-out-signed"]
  });
  assertEqual(
    isSoldOut(preorderBundle, createCatalog([soldOutSigned, preorderBundle])),
    true,
    "preorder bundle follows component stock"
  );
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

await runTests();
console.log("commerce catalog tests passed");
