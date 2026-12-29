import type { APIRoute } from "astro";
import { resolveDownload } from "@/lib/downloads/resolveDownload";
import { enforceRateLimit, isRateLimitConfigurationError } from "@/lib/security/rateLimit";
import { readClientIp } from "@/lib/security/request";

export const prerender = false;

export const GET: APIRoute = async ({ params, request }) => {
  if (!params.token) {
    return new Response("Missing download token.", { status: 400 });
  }

  try {
    const limit = await enforceRateLimit({
      bucket: "download-ip",
      key: readClientIp(request),
      limit: 30,
      windowMs: 60 * 60 * 1000
    });

    if (!limit.ok) {
      return new Response("Too many download attempts. Try again later.", { status: 429 });
    }
  } catch (error) {
    if (isRateLimitConfigurationError(error)) {
      return new Response("Downloads are temporarily unavailable.", { status: 500 });
    }
    /* Rate-limit table may be missing; still resolve the hashed token. */
  }

  return resolveDownload(params.token);
};
