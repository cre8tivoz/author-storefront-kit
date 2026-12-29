import type { APIRoute } from "astro";
import type Stripe from "stripe";
import { claimWebhookEvent, completeWebhookEvent, releaseWebhookEvent } from "@/lib/db/webhookEvents";
import { createEntitlement } from "@/lib/downloads/createEntitlement";
import { createDownloadToken } from "@/lib/downloads/createToken";
import { persistOrder } from "@/lib/db/orders";
import { sendAdminNotification } from "@/lib/email/sendAdminNotification";
import { sendOrderConfirmation } from "@/lib/email/sendOrderConfirmation";
import type { OrderDownloadLink } from "@/lib/email/templates";
import { mapLineItemsToCatalog } from "@/lib/stripe/mapLineItems";
import { getStripeClient, verifyWebhook } from "@/lib/stripe/verifyWebhook";
import { getRequiredEnv } from "@/lib/utils/env";

export const prerender = false;

// Deferred payment methods (SEPA, Boleto, Klarna) complete the checkout session
// with `payment_status: "unpaid"`. Entitlements are minted only once the money
// is actually there, which for those methods is a later async event.
const FULFILMENT_EVENTS = new Set([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded"
]);
const ASYNC_PAYMENT_FAILED = "checkout.session.async_payment_failed";

export const POST: APIRoute = async ({ request }) => {
  let claim:
    | { status: "claimed"; leaseId: string }
    | { status: "duplicate" }
    | { status: "in_progress" }
    | { status: "unavailable" }
    | null = null;
  let claimedEventId: string | null = null;

  try {
    const payload = await request.text();
    const event = await verifyWebhook(payload, request.headers.get("stripe-signature"));

    const isFulfilmentEvent = FULFILMENT_EVENTS.has(event.type);
    const isAsyncFailure = event.type === ASYNC_PAYMENT_FAILED;

    if (!isFulfilmentEvent && !isAsyncFailure) {
      return new Response(JSON.stringify({ received: true }), { status: 200 });
    }

    // Idempotency: Stripe redelivers until it sees a 2xx. Claim the event
    // so entitlements and counters are minted exactly once no matter how
    // many times it arrives.
    claim = await claimWebhookEvent(event.id, event.type);
    claimedEventId = event.id;

    if (claim.status === "duplicate") {
      return new Response(JSON.stringify({ received: true }), { status: 200 });
    }

    if (claim.status === "in_progress") {
      return new Response(JSON.stringify({ error: "Event is already being processed." }), {
        status: 503
      });
    }

    if (claim.status === "unavailable") {
      return new Response(JSON.stringify({ error: "Temporarily unavailable." }), {
        status: 503
      });
    }

    const completeClaim = async () => {
      if (claim?.status === "claimed" && claimedEventId) {
        await completeWebhookEvent(claimedEventId, claim.leaseId);
      }
    };

    // The event-type guard above runs through a Set, which TypeScript cannot
    // use to narrow `event.data.object` to a checkout session.
    const session = event.data.object as Stripe.Checkout.Session;
    const stripe = getStripeClient();
    const lineItems = await stripe.checkout.sessions.listLineItems(session.id, { limit: 50 });
    const fallbackSlugs = String(session.metadata?.productSlugs ?? "")
      .split(",")
      .filter(Boolean);
    const mappedItems = await mapLineItemsToCatalog(lineItems.data, fallbackSlugs, session.metadata);
    const orderReference = session.metadata?.publicReference ?? session.client_reference_id ?? session.id;
    const siteUrl = getRequiredEnv("SITE_URL");
    const orderKind = session.metadata?.orderKind ?? "physical";
    // Stripe settles a zero-priced checkout as `no_payment_required`, not
    // `paid`; that is fulfilment-ready. Deferred methods stay `unpaid` until
    // their async event releases them.
    const isPaid =
      session.payment_status === "paid" || session.payment_status === "no_payment_required";

    const shippingDetails = (session.collected_information?.shipping_details ??
      null) as Stripe.Checkout.Session.CollectedInformation.ShippingDetails | null;

    const order = await persistOrder({
      publicReference: orderReference,
      stripeCheckoutSessionId: session.id,
      stripePaymentIntentId:
        typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id,
      stripeCustomerId: typeof session.customer === "string" ? session.customer : session.customer?.id,
      customerEmail: session.customer_details?.email ?? "unknown@example.com",
      customerName: session.customer_details?.name ?? null,
      currency: (session.currency ?? "aud").toUpperCase(),
      amountSubtotal: session.amount_subtotal ?? 0,
      amountTotal: session.amount_total ?? 0,
      amountTax: session.total_details?.amount_tax ?? null,
      amountShipping: session.total_details?.amount_shipping ?? null,
      paymentStatus: session.payment_status,
      fulfilmentStatus: isAsyncFailure ? "payment_failed" : isPaid ? "paid" : "awaiting_payment",
      orderKind,
      shipping: shippingDetails
        ? {
            name: shippingDetails.name,
            line1: shippingDetails.address?.line1 ?? null,
            line2: shippingDetails.address?.line2 ?? null,
            city: shippingDetails.address?.city ?? null,
            state: shippingDetails.address?.state ?? null,
            postcode: shippingDetails.address?.postal_code ?? null,
            country: shippingDetails.address?.country ?? null
          }
        : null,
      rawCheckoutPayload: session,
      items: mappedItems.map((item) => ({
        productSlug: item.productSlug,
        sku: item.sku,
        title: item.title,
        productType: item.productType,
        quantity: item.quantity,
        unitAmount: item.unitAmount,
        totalAmount: item.totalAmount,
        metadata: {}
      }))
    });

    if (isAsyncFailure) {
      // No entitlement is ever minted for a failed async payment; surface the
      // reference so the studio can follow up with the customer.
      await sendAdminNotification({
        orderReference,
        customerEmail: session.customer_details?.email ?? "unknown@example.com",
        orderKind,
        paymentFailed: true
      });
      await completeClaim();
      return new Response(JSON.stringify({ received: true }), { status: 200 });
    }

    if (!isPaid) {
      // Deferred payment still clearing. The order is recorded above; the
      // async_payment_succeeded event mints the entitlements.
      await completeClaim();
      return new Response(JSON.stringify({ received: true, awaitingPayment: true }), { status: 200 });
    }

    const downloads: OrderDownloadLink[] = [];

    for (const item of mappedItems) {
      const files = item.downloads();

      if (files.length === 0) {
        continue;
      }

      const matchingOrderItem = order.items.find((orderItem) => orderItem.productSlug === item.productSlug);

      if (!matchingOrderItem) {
        continue;
      }

      for (const download of files) {
        const entitlement = await createEntitlement({
          orderId: order.id,
          orderItemId: matchingOrderItem.id,
          customerEmail: session.customer_details?.email ?? "unknown@example.com",
          fileKey: download.fileKey
        });

        // Unreachable unless the upsert failed to return a row; treat any
        // such failure as retryable (the catch releases the claim).
        if (!entitlement) {
          throw new Error("Entitlement upsert returned no row.");
        }

        // On a redelivered event this returns the existing entitlement's id
        // (counter untouched), so the confirmation below always carries a
        // working link; a fresh token is minted per delivery and the download
        // cap lives on the entitlement, not the token.
        const token = await createDownloadToken(entitlement.id);
        downloads.push({
          title: download.title,
          url: `${siteUrl}/download/${token.token}`
        });
      }
    }

    await sendOrderConfirmation({
      email: session.customer_details?.email ?? "unknown@example.com",
      orderReference,
      downloads
    });

    if (orderKind !== "digital") {
      await sendAdminNotification({
        orderReference,
        customerEmail: session.customer_details?.email ?? "unknown@example.com",
        orderKind
      });
    }

    // Complete only after both notifications have been sent. An email
    // failure above falls through to the catch, which releases the claim
    // and returns 4xx, so Stripe retries the whole event and the buyer's
    // download link is never permanently suppressed. The trade-off is
    // at-least-once delivery: a crash between a successful send and this
    // line can re-send on the retry — the safer failure mode for a link.
    await completeClaim();

    return new Response(JSON.stringify({ received: true }), { status: 200 });
  } catch {
    // Return a generic error message to avoid leaking internal exception details or stack traces
    if (claim?.status === "claimed" && claimedEventId) {
      await releaseWebhookEvent(claimedEventId, claim.leaseId);
    }
    return new Response(
      JSON.stringify({
        error: "Webhook processing failed."
      }),
      { status: 400 }
    );
  }
};
