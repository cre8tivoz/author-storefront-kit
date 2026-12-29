import { getCollection } from "astro:content";
import { site } from "@/data/site";
import {
  containsPhysical,
  createCatalog,
  fileSnapshotMetadata,
  STRIPE_METADATA_KEY_LIMIT
} from "@/lib/commerce/catalog";
import { resolveCheckoutItems, type CheckoutRequestItem } from "@/lib/commerce/checkout";
import { getStripeClient } from "@/lib/stripe/verifyWebhook";
import { getRequiredEnv } from "@/lib/utils/env";

export type { CheckoutRequestItem };

export async function createCheckoutSession(items: CheckoutRequestItem[]) {
  const stripe = getStripeClient();
  const products = await getCollection("products", ({ data }) => data.active);
  const catalog = createCatalog(products);
  const resolved = resolveCheckoutItems(catalog, items);
  const siteUrl = getRequiredEnv("SITE_URL");

  const hasPhysical = resolved.some(({ product }) => containsPhysical(product, catalog));
  const orderKind = resolved.some(({ product }) => product.data.productType === "bundle")
    ? "bundle"
    : hasPhysical
      ? "physical"
      : "digital";
  const publicReference = `${site.orderPrefix}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const metadata = {
    publicReference,
    orderKind,
    productSlugs: resolved.map(({ product }) => product.data.slug).join(","),
    ...fileSnapshotMetadata(resolved, catalog)
  };

  // Refuse rather than send a truncated file list to Stripe.
  if (Object.keys(metadata).length > STRIPE_METADATA_KEY_LIMIT) {
    throw new Error("Too many download files for one checkout. Split the order.");
  }

  return stripe.checkout.sessions.create({
    mode: "payment",
    success_url: `${siteUrl}/success?ref=${publicReference}`,
    cancel_url: `${siteUrl}/cancel`,
    customer_creation: "always",
    shipping_address_collection: hasPhysical
      ? {
          allowed_countries: [...site.shippingCountries]
        }
      : undefined,
    billing_address_collection: "required",
    metadata,
    line_items: resolved.map(({ product, quantity }) => ({
      price: product.data.stripePriceId,
      quantity
    }))
  });
}
