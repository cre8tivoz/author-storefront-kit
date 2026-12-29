import { createHash, createHmac, randomBytes } from "node:crypto";
import { getOptionalEnv } from "@/lib/utils/env";

/**
 * Application-wide pepper. Bump the version when the scheme changes so old
 * and new hashes can never be confused for one another.
 */
const CLIENT_KEY_PEPPER = "author-storefront-kit:client-key:v1";

/**
 * Deployment failure, not a transient one. Callers that treat a rate-limit
 * failure as advisory (checkout, magic-link verification, downloads) must fail
 * closed on this instead of continuing without a limit.
 */
export class ClientKeyHashSecretMissingError extends Error {
  constructor() {
    super("CLIENT_KEY_HASH_SECRET is not configured.");
    this.name = "ClientKeyHashSecretMissingError";
  }
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("hex");
}

/**
 * One-way key for IP/email abuse counters. HMAC-SHA256 keyed by a server-only
 * secret, so knowing the public deployment URL is not enough to recompute a
 * hash for a given client and correlate rows. `CLIENT_KEY_HASH_SECRET` must be
 * generated per deployment and never reused as a public value.
 */
export function hashClientKey(value: string): string {
  const secret = getOptionalEnv("CLIENT_KEY_HASH_SECRET");
  if (!secret) {
    throw new ClientKeyHashSecretMissingError();
  }

  return createHmac("sha256", secret)
    .update(`${CLIENT_KEY_PEPPER}:${value}`)
    .digest("hex");
}
