import { sendEmail } from "@/lib/email/sendEmail";
import { orderConfirmationHtml, type OrderDownloadLink } from "@/lib/email/templates";

export async function sendOrderConfirmation(input: {
  email: string;
  orderReference: string;
  downloads?: OrderDownloadLink[];
}) {
  return sendEmail({
    to: input.email,
    subject: `Order confirmed: ${input.orderReference}`,
    html: orderConfirmationHtml(input)
  });
}
