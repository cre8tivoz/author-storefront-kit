import { getEntitlementByTokenHash, markDownloadUsed } from "@/lib/db/downloads";
import { hashDownloadToken } from "@/lib/downloads/createToken";
import { isValidOpaqueToken } from "@/lib/security/request";
import { openEbookStream } from "@/lib/storage/ebooks";

const DOWNLOAD_SECURITY_HEADERS = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer"
} as const;

export async function resolveDownload(token: string) {
  if (!isValidOpaqueToken(token)) {
    return new Response("Invalid download link.", {
      status: 404,
      headers: DOWNLOAD_SECURITY_HEADERS
    });
  }

  const tokenHash = hashDownloadToken(token);
  const result = await getEntitlementByTokenHash(tokenHash);

  if (!result) {
    return new Response("Invalid download link.", {
      status: 404,
      headers: DOWNLOAD_SECURITY_HEADERS
    });
  }

  const now = Date.now();
  const tokenExpired = new Date(result.token_expires_at).getTime() < now;
  const entitlementExpired =
    result.entitlement_expires_at !== null &&
    new Date(result.entitlement_expires_at).getTime() < now;

  if (
    result.token_status !== "active" ||
    result.entitlement_status !== "active" ||
    tokenExpired ||
    entitlementExpired
  ) {
    return new Response("This download link is no longer active.", { status: 410 });
  }

  if (result.download_count >= result.max_downloads) {
    return new Response("This download link has reached its download limit.", { status: 429 });
  }

  const ebook = await openEbookStream(result.file_key);

  if (!ebook) {
    return new Response("The requested file could not be found.", { status: 404 });
  }

  // The cap is enforced by the UPDATE, not by the read above: a concurrent
  // request can consume the last download between the check and here.
  const consumed = await markDownloadUsed(result.token_id, result.entitlement_id);

  if (!consumed) {
    // This request lost the last slot to a concurrent one; the ebook stream was
    // already opened, so release the upstream stream instead of leaking it.
    await ebook.body.cancel();
    return new Response("This download link has reached its download limit.", { status: 429 });
  }

  const rawFilename = result.file_key.split("/").at(-1) ?? "ebook";
  // Security: Sanitize filename to prevent header injection or malformed Content-Disposition headers
  const safeFilename = rawFilename.replace(/[^a-zA-Z0-9._-]/g, "_");

  return new Response(ebook.body, {
    status: 200,
    headers: {
      "Content-Type": ebook.contentType,
      "Content-Disposition": `attachment; filename="${safeFilename}"`,
      ...DOWNLOAD_SECURITY_HEADERS,
      "X-Content-Type-Options": "nosniff"
    }
  });
}
