/**
 * Shared catalogue rules for the checkout API and the product UI.
 *
 * `stockMode` is catalogue availability, not a live reservation. For
 * `manual-stock`, `stockCount` is the number of copies still available; set it
 * to `0` to sell out, and lower it after a sale. Checkout also caps the
 * quantity so a request cannot buy more copies than the count allows. Physical
 * preorders can be sold without stock.
 *
 * A bundle is limited by its own stock and by the stock of every product in
 * `bundleItems`. A bundle with a missing, inactive, coming-soon or sold-out
 * component is not for sale.
 */

export type CatalogProductData = {
  slug: string;
  title: string;
  productType: "physical" | "digital" | "bundle" | string;
  price: number;
  compareAtPrice?: number;
  stripePriceId: string;
  stockMode: "unlimited" | "manual-stock" | "preorder" | string;
  stockCount?: number;
  comingSoonLabel?: string;
  isPreorder?: boolean;
  active?: boolean;
  bundleItems?: string[];
  ebookFileKey?: string;
};

export type CatalogProduct = {
  data: CatalogProductData;
};

export type Catalog = ReadonlyMap<string, CatalogProduct>;

export type DownloadFile = {
  fileKey: string;
  title: string;
};

/** The API cap for one physical line, kept from the original checkout route. */
export const MAX_PHYSICAL_QUANTITY = 99;

export function createCatalog<T extends CatalogProduct>(
  products: readonly T[]
): ReadonlyMap<string, T> {
  return new Map(products.map((product) => [product.data.slug, product]));
}

/**
 * A bundle that contains itself, directly or through another bundle, can
 * never be fulfilled. The home page runs this over the full, unfiltered
 * catalogue at build time, so a cycle (active or not) fails the build.
 * Request-time code never calls it: a throw there would block every
 * purchase, library view and reissue. Traversal stays cycle-safe instead.
 */
/**
 * Build-time catalogue validation over every product, active or not:
 * slugs must be unique (a duplicate would silently replace another product
 * in the slug map) and bundles must not form cycles.
 */
export function assertValidCatalog(products: readonly CatalogProduct[]): void {
  const slugs = new Set<string>();

  for (const { data } of products) {
    if (slugs.has(data.slug)) {
      throw new Error(`Duplicate product slug: ${data.slug}`);
    }

    slugs.add(data.slug);
  }

  assertNoBundleCycles(createCatalog(products));
}

export function assertNoBundleCycles(catalog: Catalog): void {
  const done = new Set<string>();

  const visit = (slug: string, path: string[]) => {
    if (done.has(slug)) {
      return;
    }

    const index = path.indexOf(slug);
    if (index !== -1) {
      throw new Error(`Bundle cycle in products: ${[...path.slice(index), slug].join(" -> ")}`);
    }

    const product = catalog.get(slug);
    if (product?.data.productType === "bundle") {
      for (const item of product.data.bundleItems ?? []) {
        visit(item, [...path, slug]);
      }
    }

    done.add(slug);
  };

  for (const slug of catalog.keys()) {
    visit(slug, []);
  }
}

/** Only a higher compare-at price is a real saving; anything else is noise. */
export function compareAtPriceFor(product: CatalogProduct): number | undefined {
  const { compareAtPrice, price } = product.data;

  return compareAtPrice !== undefined && compareAtPrice > price ? compareAtPrice : undefined;
}

export function bundleComponents(
  product: CatalogProduct,
  catalog: Catalog
): { components: CatalogProduct[]; missing: string[] } {
  const components: CatalogProduct[] = [];
  const missing: string[] = [];

  for (const slug of product.data.bundleItems ?? []) {
    const component = catalog.get(slug);

    if (component) {
      components.push(component);
    } else {
      missing.push(slug);
    }
  }

  return { components, missing };
}

function isUnavailable(product: CatalogProduct): boolean {
  return product.data.active === false || Boolean(product.data.comingSoonLabel);
}

function usesManualStock({ data }: CatalogProduct): boolean {
  return data.stockMode === "manual-stock" &&
    (data.productType === "bundle" || (data.productType === "physical" && !data.isPreorder));
}

type StockDemand = Map<string, { product: CatalogProduct; quantity: number }>;

/**
 * Count every occurrence of a stock-limited product. Track only the current
 * path for cycle detection, so shared components in sibling branches count
 * once per occurrence. Returns false if any product is unavailable.
 */
export function collectStockDemand(
  product: CatalogProduct,
  quantity: number,
  catalog: Catalog,
  demand: StockDemand,
  seen: ReadonlySet<string> = new Set()
): boolean {
  const { data } = product;

  if (isUnavailable(product)) {
    return false;
  }

  if (data.productType === "bundle") {
    const { components, missing } = bundleComponents(product, catalog);

    if (seen.has(data.slug) || missing.length > 0 || components.length === 0) {
      return false;
    }

    const nextSeen = new Set(seen).add(data.slug);
    for (const component of components) {
      if (!collectStockDemand(component, quantity, catalog, demand, nextSeen)) {
        return false;
      }
    }
  }

  if (usesManualStock(product)) {
    demand.set(data.slug, {
      product,
      quantity: (demand.get(data.slug)?.quantity ?? 0) + quantity
    });
  }

  return true;
}

export function findStockShortage(demand: StockDemand): CatalogProduct | undefined {
  for (const { product, quantity } of demand.values()) {
    if ((product.data.stockCount ?? 0) < quantity) {
      return product;
    }
  }
}

/**
 * The most copies of this product that one order may contain.
 * Returns `0` when the product cannot be bought.
 */
export function maxQuantityFor(
  product: CatalogProduct,
  catalog: Catalog,
  seen: ReadonlySet<string> = new Set()
): number {
  if (isUnavailable(product)) {
    return 0;
  }

  if (product.data.productType === "digital") {
    // One file per order; the entitlement, not the quantity, controls access.
    return 1;
  }

  if (product.data.productType === "bundle") {
    const demand: StockDemand = new Map();
    return collectStockDemand(product, 1, catalog, demand, seen) && !findStockShortage(demand) ? 1 : 0;
  }

  return usesManualStock(product)
    ? Math.min(MAX_PHYSICAL_QUANTITY, product.data.stockCount ?? 0)
    : MAX_PHYSICAL_QUANTITY;
}

export function isSoldOut(product: CatalogProduct, catalog: Catalog): boolean {
  return maxQuantityFor(product, catalog) === 0;
}

/** True when the order must collect a shipping address. */
export function containsPhysical(
  product: CatalogProduct,
  catalog: Catalog,
  seen: ReadonlySet<string> = new Set()
): boolean {
  const data = product.data;

  if (data.productType === "physical") {
    return true;
  }

  if (data.productType === "digital") {
    return false;
  }

  if (seen.has(data.slug)) {
    return false;
  }

  const nextSeen = new Set(seen).add(data.slug);

  return bundleComponents(product, catalog).components.some((component) =>
    containsPhysical(component, catalog, nextSeen)
  );
}

/**
 * The downloadable files a purchase grants: the product's own file, if it
 * has one, plus (for a bundle) every file in `bundleItems`.
 */
export function downloadableFiles(
  product: CatalogProduct,
  catalog: Catalog,
  seen: ReadonlySet<string> = new Set()
): DownloadFile[] {
  const files: DownloadFile[] = [];
  const fileKeys = new Set<string>();

  const add = (fileKey: string | undefined, title: string) => {
    if (!fileKey || fileKeys.has(fileKey)) {
      return;
    }

    fileKeys.add(fileKey);
    files.push({ fileKey, title });
  };

  // Any product may carry its own file (for example a hardcover that
  // includes the ebook); that was granted before bundles existed.
  add(product.data.ebookFileKey, product.data.title);

  if (product.data.productType === "bundle" && !seen.has(product.data.slug)) {
    const nextSeen = new Set(seen).add(product.data.slug);

    for (const component of bundleComponents(product, catalog).components) {
      for (const file of downloadableFiles(component, catalog, nextSeen)) {
        add(file.fileKey, file.title);
      }
    }
  }

  return files;
}

/**
 * Checkout snapshots each line's download files into the Stripe session
 * metadata, so fulfilment delivers exactly what was sold even if a bundle's
 * contents or a product's file change before the webhook arrives or retries.
 *
 * `fileSnapshot: "v1"` marks a session that carries snapshots. Each line's
 * newline-separated file keys are split across `files_<line>_<part>` values
 * (Stripe caps a value at 500 characters). On a marked session, a line with
 * no keys sold no files. Sessions without the marker predate snapshots.
 */
export const FILE_SNAPSHOT_MARKER_KEY = "fileSnapshot";
export const FILE_SNAPSHOT_VERSION = "v1";

/** Stripe metadata limits: 500 characters per value, 50 keys per object. */
const STRIPE_METADATA_VALUE_LIMIT = 500;
export const STRIPE_METADATA_KEY_LIMIT = 50;

export function fileSnapshotMetadata(
  lines: readonly { product: CatalogProduct }[],
  catalog: Catalog
): Record<string, string> {
  const metadata: Record<string, string> = { [FILE_SNAPSHOT_MARKER_KEY]: FILE_SNAPSHOT_VERSION };

  lines.forEach(({ product }, line) => {
    const parts: string[] = [];
    let current = "";

    for (const { fileKey } of downloadableFiles(product, catalog)) {
      if (fileKey.length > STRIPE_METADATA_VALUE_LIMIT) {
        throw new Error(`Download file key is too long to check out: ${product.data.slug}`);
      }

      const next = current ? `${current}\n${fileKey}` : fileKey;

      if (next.length > STRIPE_METADATA_VALUE_LIMIT) {
        parts.push(current);
        current = fileKey;
      } else {
        current = next;
      }
    }

    if (current) {
      parts.push(current);
    }

    parts.forEach((part, index) => {
      metadata[`files_${line}_${index}`] = part;
    });
  });

  return metadata;
}

/**
 * The snapshot for one line: `undefined` for a session created before
 * snapshots existed, otherwise the file keys sold on that line (possibly none).
 */
export function readFileSnapshot(
  metadata: Readonly<Record<string, string>> | null | undefined,
  line: number
): string[] | undefined {
  if (metadata?.[FILE_SNAPSHOT_MARKER_KEY] !== FILE_SNAPSHOT_VERSION) {
    return undefined;
  }

  const fileKeys: string[] = [];

  for (let part = 0; metadata[`files_${line}_${part}`] !== undefined; part += 1) {
    fileKeys.push(...metadata[`files_${line}_${part}`].split("\n").filter(Boolean));
  }

  return [...new Set(fileKeys)];
}

/**
 * The files to grant for one paid line. Uses the checkout snapshot when the
 * session has one; titles come from the current catalogue where the file is
 * still listed, otherwise from the purchased product.
 *
 * Sessions created before snapshots existed keep the grant scope they were
 * sold under: the purchased product's own file only, never bundle
 * components, which the live catalogue cannot prove were part of the sale.
 * Called only on the paid path.
 */
export function downloadsForLine(
  product: CatalogProduct,
  catalog: Catalog,
  snapshot: readonly string[] | undefined
): DownloadFile[] {
  if (snapshot !== undefined) {
    const titles = new Map<string, string>();

    for (const candidate of catalog.values()) {
      const { ebookFileKey, title } = candidate.data;

      if (ebookFileKey && !titles.has(ebookFileKey)) {
        titles.set(ebookFileKey, title);
      }
    }

    return snapshot.map((fileKey) => ({
      fileKey,
      title: titles.get(fileKey) ?? product.data.title
    }));
  }

  const { ebookFileKey, title } = product.data;
  return ebookFileKey ? [{ fileKey: ebookFileKey, title }] : [];
}

/**
 * A reader-facing name for one entitlement. A bundle grants several files
 * against one order line, so the order line's title alone cannot tell them
 * apart. Prefer the catalogue title of the product that owns the file; fall
 * back to the order title plus the file name (never a storage URL).
 */
export function entitlementDisplayTitle(
  orderTitle: string,
  fileKey: string,
  catalog: Catalog
): string {
  for (const product of catalog.values()) {
    if (product.data.ebookFileKey === fileKey) {
      return product.data.title;
    }
  }

  const fileName = fileKey.split(/[?#]/)[0].split("/").filter(Boolean).pop();
  return fileName ? `${orderTitle} (${fileName})` : orderTitle;
}
