import type { APIRoute } from "astro";
import {
  isKitDemoAuthBypassEnabled,
  isKitDemoIdentity,
  kitDemoRoleFor
} from "@/lib/auth/demo";
import {
  createMagicLink,
  createSession,
  loginPathFor,
  resolveMagicLinkPurpose,
  sessionCookieHeader
} from "@/lib/auth/session";
import { recordAdminAuthEvent } from "@/lib/db/adminAuthEvents";
import { sendEmail } from "@/lib/email/sendEmail";
import { magicLinkHtml } from "@/lib/email/templates";
import { isHoneypotFilled, normalizeEmail } from "@/lib/security/email";
import { enforceRateLimit } from "@/lib/security/rateLimit";
import { isSameOrigin, jsonError, readClientIp, redirectTo } from "@/lib/security/request";
import { getRequiredEnv } from "@/lib/utils/env";

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  if (!isSameOrigin(request)) {
    return jsonError("Invalid request origin.", 403);
  }

  const formData = await request.formData();
  if (isHoneypotFilled(formData)) {
    return redirectTo("/login?sent=1");
  }

  const email = normalizeEmail(formData.get("email"));
  if (!email) {
    return jsonError("A valid email is required.", 400);
  }

  try {
    const ipLimit = await enforceRateLimit({
      bucket: "magic-ip",
      key: readClientIp(request),
      limit: 8,
      windowMs: 60 * 60 * 1000
    });
    const emailLimit = await enforceRateLimit({
      bucket: "magic-email",
      key: email,
      limit: 3,
      windowMs: 60 * 60 * 1000
    });

    if (!ipLimit.ok || !emailLimit.ok) {
      return jsonError("Please wait before requesting another link.", 429);
    }

    // Kit demo identities sign in without an inbox. The session is minted
    // server-side, so no sign-in link or token is placed in a URL, redirect
    // Location, or page — it only ever travels in the HttpOnly cookie.
    // Real addresses (ADMIN_EMAILS, orders, entitlements) always go through
    // the emailed magic link, even in demo mode.
    if (isKitDemoAuthBypassEnabled() && isKitDemoIdentity(email)) {
      const role = kitDemoRoleFor(email);
      const sessionToken = await createSession(email, role);
      const response = redirectTo(loginPathFor(role));
      response.headers.append("Set-Cookie", sessionCookieHeader(sessionToken));
      return response;
    }

    const purpose = await resolveMagicLinkPurpose(email);
    if (purpose) {
      const token = await createMagicLink(email, purpose);
      const verifyUrl = new URL("/login/confirm", getRequiredEnv("SITE_URL"));
      verifyUrl.searchParams.set("token", token);

      const delivery = await sendEmail({
        to: email,
        subject: purpose === "admin" ? "Your admin sign-in link" : "Your library sign-in link",
        html: magicLinkHtml({
          verifyUrl: verifyUrl.href,
          purpose
        })
      });

      if (purpose === "admin" && !delivery.skipped) {
        await recordAdminAuthEvent({ event: "issued", email, request });
      }
    }

    return redirectTo("/login?sent=1");
  } catch {
    return jsonError("Unable to send sign-in link.", 500);
  }
};
