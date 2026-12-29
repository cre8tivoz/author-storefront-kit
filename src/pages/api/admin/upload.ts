import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { getSession, readSessionCookie } from "@/lib/auth/session";
import { recordEbookUpload } from "@/lib/db/library";
import { putPrivateEbook } from "@/lib/downloads/putPrivateEbook";
import { enforceRateLimit } from "@/lib/security/rateLimit";
import {
  isSameOrigin,
  jsonError,
  readClientIp,
  readFormData,
  redirectTo
} from "@/lib/security/request";

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  if (!isSameOrigin(request)) {
    return jsonError("Invalid request origin.", 403);
  }

  const session = await getSession(readSessionCookie(request));
  if (!session || session.role !== "admin") {
    return jsonError("Admin sign-in required.", 401);
  }

  const limit = await enforceRateLimit({
    bucket: "upload-admin",
    key: session.email,
    limit: 10,
    windowMs: 60 * 60 * 1000
  });

  if (!limit.ok) {
    return jsonError("Upload limit reached. Try again later.", 429);
  }

  const ipLimit = await enforceRateLimit({
    bucket: "upload-ip",
    key: readClientIp(request),
    limit: 10,
    windowMs: 60 * 60 * 1000
  });

  if (!ipLimit.ok) {
    return jsonError("Upload limit reached. Try again later.", 429);
  }

  const formData = await readFormData(request);
  if (!formData) {
    return jsonError("Invalid form submission.", 400);
  }

  const productSlug = String(formData.get("productSlug") ?? "").trim();
  const file = formData.get("file");

  if (!productSlug || !(file instanceof File)) {
    return jsonError("Choose a digital product and an ebook file.", 400);
  }

  const products = await getCollection("products", ({ data }) => data.slug === productSlug && data.active);
  const product = products[0];
  const fileKey = product?.data.ebookFileKey;

  if (!fileKey || product.data.productType !== "digital") {
    return jsonError("That product is not configured for gated ebook storage.", 400);
  }

  try {
    const stored = await putPrivateEbook({ fileKey, file });
    await recordEbookUpload({
      productSlug,
      fileKey,
      contentType: stored.contentType,
      byteSize: stored.byteSize,
      uploadedBy: session.email
    });
    return redirectTo("/admin?uploaded=1");
  } catch {
    // Return a generic error message to avoid leaking internal exception details or stack traces
    return jsonError("Upload failed.", 400);
  }
};
