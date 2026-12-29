import { getCollection } from "astro:content";
import type Stripe from "stripe";
import { createCatalog, downloadsForLine, readFileSnapshot } from "@/lib/commerce/catalog";

export async function mapLineItemsToCatalog(
  lineItems: Stripe.ApiList<Stripe.LineItem>["data"],
  fallbackSlugs: string[] = [],
  sessionMetadata: Record<string, string> | null | undefined = {}
) {
  const products = await getCollection("products");
  const catalog = createCatalog(products);

  // Bolt Optimization: Construct O(1) hash maps by stripePriceId and slug
  // to avoid repeated linear scans (O(N*M)) over products during line item mapping.
  const byPriceId = new Map(
    products
      .filter((p) => Boolean(p.data.stripePriceId))
      .map((product) => [product.data.stripePriceId, product])
  );
  const bySlug = new Map(products.map((product) => [product.data.slug, product]));

  return lineItems.map((lineItem, index) => {
    const priceId = lineItem.price?.id;
    const fallbackSlug = fallbackSlugs[index];
    const matched = (priceId ? byPriceId.get(priceId) : undefined) ?? (fallbackSlug ? bySlug.get(fallbackSlug) : undefined);

    if (!matched) {
      throw new Error(`Could not map line item ${lineItem.id} to a product.`);
    }

    return {
      productSlug: matched.data.slug,
      sku: matched.data.sku,
      title: matched.data.title,
      productType: matched.data.productType,
      quantity: lineItem.quantity ?? 1,
      unitAmount: Math.round((lineItem.price?.unit_amount ?? 0) / 1),
      totalAmount: Math.round((lineItem.amount_total ?? 0) / 1),
      // Resolved on demand, on the paid path only: a legacy session whose
      // bundle no longer resolves must not block recording an unpaid order
      // or a failed payment.
      downloads: () => downloadsForLine(matched, catalog, readFileSnapshot(sessionMetadata, index))
    };
  });
}
