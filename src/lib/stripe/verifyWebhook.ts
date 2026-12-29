import Stripe from "stripe";
import { getRequiredEnv } from "@/lib/utils/env";

export function getStripeClient() {
  return new Stripe(getRequiredEnv("STRIPE_SECRET_KEY"), {
    httpClient: Stripe.createFetchHttpClient()
  });
}

export async function verifyWebhook(payload: string, signature: string | null) {
  if (!signature) {
    throw new Error("Missing Stripe signature.");
  }

  const stripe = getStripeClient();
  return stripe.webhooks.constructEventAsync(
    payload,
    signature,
    getRequiredEnv("STRIPE_WEBHOOK_SECRET")
  );
}
