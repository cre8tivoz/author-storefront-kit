import type { APIRoute } from "astro";
import { createCheckoutSession } from "@/lib/stripe/createCheckoutSession";
import { enforceRateLimit, isRateLimitConfigurationError } from "@/lib/security/rateLimit";
import { isSameOrigin, jsonError, readClientIp } from "@/lib/security/request";

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  if (!isSameOrigin(request)) {
    return jsonError("Invalid request origin.", 403);
  }

  try {
    const ipLimit = await enforceRateLimit({
      bucket: "checkout-ip",
      key: readClientIp(request),
      limit: 20,
      windowMs: 60 * 60 * 1000
    });

    if (!ipLimit.ok) {
      return jsonError("Too many checkout requests. Please try again later.", 429);
    }
  } catch (error) {
    if (isRateLimitConfigurationError(error)) {
      return jsonError("Checkout is temporarily unavailable.", 500);
    }
    /* Rate-limit table may be missing or temporarily unavailable; continue processing checkout. */
  }

  try {
    const contentType = request.headers.get("content-type") ?? "";
    let items: Array<{ slug: string; quantity?: number }> = [];

    if (contentType.includes("application/json")) {
      items = (await request.json()).items ?? [];
    } else {
      const formData = await request.formData();
      items = [
        {
          slug: String(formData.get("slug") ?? ""),
          quantity: Number(formData.get("quantity") ?? 1)
        }
      ];
    }

    const session = await createCheckoutSession(items);

    if (!contentType.includes("application/json")) {
      return Response.redirect(session.url ?? "/cancel", 303);
    }

    return new Response(
      JSON.stringify({
        id: session.id,
        url: session.url
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json"
        }
      }
    );
  } catch {
    // Return a generic error message to avoid leaking internal exception details or stack traces
    return new Response(
      JSON.stringify({
        error: "Unable to create checkout session."
      }),
      {
        status: 400,
        headers: {
          "Content-Type": "application/json"
        }
      }
    );
  }
};
