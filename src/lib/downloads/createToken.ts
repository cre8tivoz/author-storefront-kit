import { createHash, randomBytes } from "node:crypto";
import { insertDownloadToken } from "@/lib/db/downloads";
import { getOptionalEnv } from "@/lib/utils/env";

export function hashDownloadToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createDownloadToken(entitlementId: string) {
  const rawToken = randomBytes(24).toString("hex");
  const tokenHash = hashDownloadToken(rawToken);
  const ttlHours = Number(getOptionalEnv("DOWNLOAD_TOKEN_TTL_HOURS") ?? "72");
  const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000).toISOString();

  await insertDownloadToken({
    entitlementId,
    tokenHash,
    expiresAt
  });

  return {
    token: rawToken,
    expiresAt
  };
}
