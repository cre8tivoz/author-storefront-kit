import {
  bundleComponents,
  collectStockDemand,
  findStockShortage,
  maxQuantityFor,
  type Catalog,
  type CatalogProduct
} from "./catalog.ts";

export type CheckoutRequestItem = {
  slug: string;
  quantity?: number;
};

export type ResolvedCheckoutItem = {
  product: CatalogProduct;
  quantity: number;
};

/**
 * Validate a checkout request against the trusted catalogue. The API alone
 * decides which products and quantities reach Stripe; the browser supplies
 * slugs only.
 */
export function resolveCheckoutItems(
  catalog: Catalog,
  items: CheckoutRequestItem[]
): ResolvedCheckoutItem[] {
  if (!Array.isArray(items) || !items.length) {
    throw new Error("At least one item is required to create checkout.");
  }

  if (items.length > 20) {
    throw new Error("Too many items in checkout request.");
  }

  // Merge repeated slugs before applying the stock cap. Otherwise a request
  // could split one title across lines and buy more than stockCount. The
  // order table keys items by product, so duplicates would also collide there.
  const requested = new Map<string, number>();

  for (const item of items) {
    if (!item || typeof item !== "object" || typeof item.slug !== "string") {
      throw new Error("Invalid item format.");
    }

    // Input validation: ensure quantity is a valid positive integer between 1 and 99
    const parsedQty = Math.floor(Number(item.quantity ?? 1));
    const quantity = Number.isInteger(parsedQty) && parsedQty > 0 ? Math.min(99, parsedQty) : 1;

    requested.set(item.slug, Math.min(99, (requested.get(item.slug) ?? 0) + quantity));
  }

  const resolved = [...requested].map(([slug, requestedQuantity]) => {
    const product = catalog.get(slug);
    if (!product) {
      throw new Error(`Unknown product slug: ${slug}`);
    }

    if (product.data.comingSoonLabel) {
      throw new Error(`Product is not available for checkout: ${slug}`);
    }

    // A bundle is only sellable when every included product is still in the
    // catalogue. maxQuantityFor also caps quantity by component stock.
    if (product.data.productType === "bundle" && bundleComponents(product, catalog).missing.length > 0) {
      throw new Error(`Bundle contains unavailable items: ${slug}`);
    }

    const maxQuantity = maxQuantityFor(product, catalog);
    if (maxQuantity < 1) {
      throw new Error(`Product is sold out: ${slug}`);
    }

    return {
      product,
      quantity: Math.min(requestedQuantity, maxQuantity)
    };
  });

  const demand = new Map<string, { product: CatalogProduct; quantity: number }>();

  for (const { product, quantity } of resolved) {
    collectStockDemand(product, quantity, catalog, demand);
  }

  const shortage = findStockShortage(demand);
  if (shortage) {
    throw new Error(`Not enough stock: ${shortage.data.slug}`);
  }

  return resolved;
}
