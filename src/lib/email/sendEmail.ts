import { Resend } from "resend";
import { getOptionalEnv } from "@/lib/utils/env";

export async function sendEmail(input: {
  to: string;
  subject: string;
  html: string;
  replyTo?: string;
}): Promise<{ skipped: true } | { skipped: false; id: string }> {
  const apiKey = getOptionalEnv("RESEND_API_KEY");
  const from = getOptionalEnv("ORDER_FROM_EMAIL");

  if (!apiKey || !from) {
    return { skipped: true };
  }

  const resend = new Resend(apiKey);
  const result = await resend.emails.send({
    from,
    to: input.to,
    subject: input.subject,
    html: input.html,
    replyTo: input.replyTo
  });

  if (result.error) {
    throw new Error(result.error.message ?? "Email delivery failed.");
  }

  if (!result.data?.id) {
    throw new Error("Email delivery failed.");
  }

  return {
    skipped: false,
    id: result.data.id
  };
}
