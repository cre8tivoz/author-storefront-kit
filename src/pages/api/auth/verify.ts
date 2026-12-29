import type { APIRoute } from "astro";
import {
  consumeMagicLink,
  createSession,
  loginPathFor,
  sessionCookieHeader
} from "@/lib/auth/session";
import { recordAdminAuthEvent } from "@/lib/db/adminAuthEvents";
import { enforceRateLimit, isRateLimitConfigurationError } from "@/lib/security/rateLimit";
import {
  isSameOrigin,
  isValidOpaqueToken,
  jsonError,
  readClientIp,
  readFormData,
  redirectTo
} from "@/lib/security/request";

export const prerender = false;

export const GET: APIRoute = async ({ request }) => {
  const token = new URL(request.url).searchParams.get("token")?.trim() ?? "";

  if (!isValidOpaqueToken(token)) {
    return redirectTo("/login?error=missing");
  }

  const response = redirectTo(`/login/confirm?token=${encodeURIComponent(token)}`);
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
};

export const POST: APIRoute = async ({ request }) => {
  if (!isSameOrigin(request)) {
    return jsonError("Invalid request origin.", 403);
  }

  try {
    const ipLimit = await enforceRateLimit({
      bucket: "verify-ip",
      key: readClientIp(request),
      limit: 15,
      windowMs: 15 * 60 * 1000
    });

    if (!ipLimit.ok) {
      return jsonError("Too many verification attempts. Try again later.", 429);
    }
  } catch (error) {
    if (isRateLimitConfigurationError(error)) {
      return jsonError("Sign-in is temporarily unavailable.", 500);
    }
    /* Rate-limit table may be missing; still verify the hashed token. */
  }

  const formData = await readFormData(request);
  if (!formData) {
    return jsonError("Invalid form submission.", 400);
  }

  const token = String(formData.get("token") ?? "").trim();

  if (!isValidOpaqueToken(token)) {
    return redirectTo("/login?error=missing");
  }

  try {
    const claimed = await consumeMagicLink(token);
    if (!claimed) {
      await recordAdminAuthEvent({ event: "failed", request });
      return redirectTo("/login?error=expired");
    }

    const sessionToken = await createSession(claimed.email, claimed.role);
    if (claimed.role === "admin") {
      await recordAdminAuthEvent({ event: "succeeded", email: claimed.email, request });
    }

    const destination = loginPathFor(claimed.role);
    const response = redirectTo(destination);
    response.headers.set("Referrer-Policy", "no-referrer");
    response.headers.append("Set-Cookie", sessionCookieHeader(sessionToken));
    return response;
  } catch {
    // Return a generic error message to avoid leaking internal exception details or stack traces
    return jsonError("Sign-in failed.", 500);
  }
};
