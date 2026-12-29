import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { sendEmail } from "@/lib/email/sendEmail";
import { waitlistAdminHtml } from "@/lib/email/templates";
import { insertWaitlistSignup } from "@/lib/db/waitlist";
import { isHoneypotFilled, normalizeEmail } from "@/lib/security/email";
import { hashClientKey } from "@/lib/security/hash";
import { enforceRateLimit } from "@/lib/security/rateLimit";
import { isSameOrigin, jsonError, readClientIp, readFormData, redirectTo } from "@/lib/security/request";
import { getOptionalEnv } from "@/lib/utils/env";

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  if (!isSameOrigin(request)) {
    return jsonError("Invalid request origin.", 403);
  }

  const formData = await readFormData(request);
  if (!formData) {
    return jsonError("Invalid form submission.", 400);
  }

  if (isHoneypotFilled(formData)) {
    return redirectTo("/interest-recorded");
  }

  const email = normalizeEmail(formData.get("email"));
  const productSlug = String(formData.get("productSlug") ?? "").trim();

  if (!email || !productSlug) {
    return jsonError("A valid email and product are required.", 400);
  }

  const products = await getCollection("products", ({ data }) => data.slug === productSlug && data.active);
  const product = products[0];

  if (!product?.data.comingSoonLabel) {
    return jsonError("This edition is not collecting interest.", 400);
  }

  try {
    const ip = readClientIp(request);
    const ipLimit = await enforceRateLimit({
      bucket: "waitlist-ip",
      key: ip,
      limit: 8,
      windowMs: 60 * 60 * 1000
    });
    const emailLimit = await enforceRateLimit({
      bucket: "waitlist-email",
      key: email,
      limit: 4,
      windowMs: 60 * 60 * 1000
    });

    if (!ipLimit.ok || !emailLimit.ok) {
      return jsonError("Please wait before submitting again.", 429);
    }

    const result = await insertWaitlistSignup({
      email,
      productSlug,
      bookSlug: product.data.linkedBookSlug,
      ipHash: hashClientKey(ip)
    });

    if (result === "inserted") {
      const admin = getOptionalEnv("ADMIN_NOTIFICATION_EMAIL");
      if (admin) {
        try {
          await sendEmail({
            to: admin,
            subject: `Paperback interest: ${product.data.title}`,
            html: waitlistAdminHtml({
              email,
              productSlug,
              bookSlug: product.data.linkedBookSlug
            })
          });
        } catch {
          /* Shopper interest is saved; admin notice is best-effort. */
        }
      }
    }

    return redirectTo("/interest-recorded");
  } catch {
    return jsonError("Unable to save interest.", 500);
  }
};
