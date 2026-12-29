import { escapeHtml } from "@/lib/security/email";
import { site } from "@/data/site";

function wrap(body: string): string {
  return `
    <div style="font-family:Georgia,serif;line-height:1.5;color:#171411;max-width:36rem;">
      <p style="letter-spacing:0.12em;text-transform:uppercase;font-size:12px;color:#5f564e;">${escapeHtml(site.name)}</p>
      ${body}
    </div>
  `;
}

export type OrderDownloadLink = { title: string; url: string };

export function orderConfirmationHtml(input: {
  orderReference: string;
  downloads?: OrderDownloadLink[];
}): string {
  const reference = escapeHtml(input.orderReference);
  const downloads = input.downloads ?? [];
  // One link per purchased title: a multi-title order must not overwrite all
  // but the last ebook's link.
  const download =
    downloads.length > 0
      ? `<p>Your secure ${downloads.length === 1 ? "ebook link is" : "ebook links are"} ready. Each link expires and has a download limit.</p>
    <ul>
      ${downloads
        .map((item) => `<li><a href="${escapeHtml(item.url)}">${escapeHtml(item.title)}</a></li>`)
        .join("\n      ")}
    </ul>`
      : "<p>If your purchase includes a physical item, fulfilment begins after payment confirmation.</p>";

  return wrap(`
    <p>Thank you for your order.</p>
    <p>Your reference is <strong>${reference}</strong>.</p>
    ${download}
  `);
}

export function adminOrderHtml(input: {
  orderReference: string;
  customerEmail: string;
  orderKind: string;
}): string {
  return wrap(`
    <p>A new order has been paid.</p>
    <p>Reference: <strong>${escapeHtml(input.orderReference)}</strong></p>
    <p>Customer: ${escapeHtml(input.customerEmail)}</p>
    <p>Order kind: ${escapeHtml(input.orderKind)}</p>
  `);
}

export function adminPaymentFailedHtml(input: {
  orderReference: string;
  customerEmail: string;
  orderKind: string;
}): string {
  return wrap(`
    <p>A payment for an order failed. No access has been granted.</p>
    <p>Reference: <strong>${escapeHtml(input.orderReference)}</strong></p>
    <p>Customer: ${escapeHtml(input.customerEmail)}</p>
    <p>Order kind: ${escapeHtml(input.orderKind)}</p>
  `);
}

export function waitlistAdminHtml(input: {
  email: string;
  productSlug: string;
  bookSlug: string;
}): string {
  return wrap(`
    <p>Paperback interest recorded.</p>
    <p>Email: ${escapeHtml(input.email)}</p>
    <p>Product: ${escapeHtml(input.productSlug)}</p>
    <p>Book: ${escapeHtml(input.bookSlug)}</p>
  `);
}

export function magicLinkHtml(input: { verifyUrl: string; purpose: "admin" | "customer" }): string {
  const label = input.purpose === "admin" ? "studio admin" : "reader library";

  return wrap(`
    <p>Use this single-use link to open your ${escapeHtml(label)}. It expires in 15 minutes.</p>
    <p><a href="${escapeHtml(input.verifyUrl)}">Continue</a></p>
    <p>If you did not request this, ignore the email. The link cannot be reused.</p>
  `);
}

export function downloadReissueHtml(input: { downloadUrl: string; title: string }): string {
  return wrap(`
    <p>A new download link for <strong>${escapeHtml(input.title)}</strong> is ready.</p>
    <p><a href="${escapeHtml(input.downloadUrl)}">Download</a></p>
    <p>Older links stay limited by the original download cap.</p>
  `);
}
