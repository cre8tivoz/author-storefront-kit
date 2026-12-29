import { sendEmail } from "@/lib/email/sendEmail";
import { adminOrderHtml, adminPaymentFailedHtml } from "@/lib/email/templates";
import { getOptionalEnv } from "@/lib/utils/env";

export async function sendAdminNotification(input: {
  orderReference: string;
  customerEmail: string;
  orderKind: string;
  /** Failed async payment: use the failure subject and body, not "paid". */
  paymentFailed?: boolean;
}) {
  const admin = getOptionalEnv("ADMIN_NOTIFICATION_EMAIL");
  if (!admin) {
    return { skipped: true };
  }

  const subject = input.paymentFailed
    ? `Payment failed: ${input.orderReference}`
    : `New ${input.orderKind} order: ${input.orderReference}`;

  return sendEmail({
    to: admin,
    subject,
    html: input.paymentFailed ? adminPaymentFailedHtml(input) : adminOrderHtml(input)
  });
}
