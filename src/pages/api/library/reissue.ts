import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { getSession, readSessionCookie } from "@/lib/auth/session";
import { createCatalog, entitlementDisplayTitle } from "@/lib/commerce/catalog";
import { getEntitlementForEmail } from "@/lib/db/library";
import { createDownloadToken } from "@/lib/downloads/createToken";
import { sendEmail } from "@/lib/email/sendEmail";
import { downloadReissueHtml } from "@/lib/email/templates";
import { enforceRateLimit } from "@/lib/security/rateLimit";
import { isSameOrigin, jsonError, readFormData, redirectTo } from "@/lib/security/request";
import { getRequiredEnv } from "@/lib/utils/env";

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  if (!isSameOrigin(request)) {
    return jsonError("Invalid request origin.", 403);
  }

  const session = await getSession(readSessionCookie(request));
  if (!session) {
    return redirectTo("/login");
  }

  const formData = await readFormData(request);
  if (!formData) {
    return jsonError("Invalid form submission.", 400);
  }

  const entitlementId = String(formData.get("entitlementId") ?? "").trim();
  if (!entitlementId) {
    return jsonError("Missing download.", 400);
  }

  const limit = await enforceRateLimit({
    bucket: "reissue",
    key: session.email,
    limit: 6,
    windowMs: 60 * 60 * 1000
  });

  if (!limit.ok) {
    return jsonError("Please wait before requesting another link.", 429);
  }

  const entitlement = await getEntitlementForEmail(entitlementId, session.email);
  if (!entitlement || entitlement.status !== "active") {
    return jsonError("That download is not available.", 404);
  }

  if (entitlement.download_count >= entitlement.max_downloads) {
    return redirectTo("/library?error=cap");
  }

  try {
    const token = await createDownloadToken(entitlement.id);
    const downloadUrl = `${getRequiredEnv("SITE_URL")}/download/${token.token}`;
    const catalog = createCatalog(await getCollection("products"));
    const title = entitlementDisplayTitle(entitlement.title, entitlement.file_key, catalog);
    await sendEmail({
      to: session.email,
      subject: `Download link: ${title}`,
      html: downloadReissueHtml({
        downloadUrl,
        title
      })
    });

    return redirectTo("/library?sent=1");
  } catch {
    return redirectTo("/library?error=send");
  }
};
