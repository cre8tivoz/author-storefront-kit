import type { SessionRole } from "@/lib/auth/session";
import { getOptionalEnv } from "@/lib/utils/env";

export const DEMO_ADMIN_EMAIL = "admin@kit.demo";
export const DEMO_READER_EMAIL = "reader@kit.demo";

/**
 * Kit demo only: sign in without an email inbox.
 *
 * Deliberately hard to switch on and tightly scoped:
 *
 * - Requires `PUBLIC_KIT_DEMO_MODE=true`. Nothing else enables it — not the
 *   theme-switcher setting, not a missing `RESEND_API_KEY` on its own.
 * - Only works while no inbox is configured (Resend). The moment real email
 *   works, this path is dead and everyone uses emailed magic links.
 * - Only the two fixed kit-demo identities above can use it. Addresses in
 *   `ADMIN_EMAILS`, on past orders, or with download entitlements never get
 *   a session without a real emailed magic link.
 *
 * The session is minted server-side in the request handler; no sign-in link
 * or token is ever placed in a URL, redirect header, page, or email.
 */
export function isKitDemoAuthBypassEnabled(): boolean {
  if (getOptionalEnv("PUBLIC_KIT_DEMO_MODE") !== "true") {
    return false;
  }

  const hasResend = Boolean(getOptionalEnv("RESEND_API_KEY") && getOptionalEnv("ORDER_FROM_EMAIL"));
  return !hasResend;
}

export function isKitDemoIdentity(email: string): boolean {
  return email === DEMO_ADMIN_EMAIL || email === DEMO_READER_EMAIL;
}

export function kitDemoRoleFor(email: string): SessionRole {
  return email === DEMO_ADMIN_EMAIL ? "admin" : "customer";
}
