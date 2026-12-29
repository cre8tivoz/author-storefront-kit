const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(value: string | FormDataEntryValue | null): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const email = value.trim().toLowerCase();

  if (email.length < 3 || email.length > 254) {
    return null;
  }

  if (email.includes("\n") || email.includes("\r") || email.includes("\0")) {
    return null;
  }

  if (!EMAIL_PATTERN.test(email)) {
    return null;
  }

  return email;
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function isHoneypotFilled(formData: FormData): boolean {
  const bait = formData.get("company_website");
  return typeof bait === "string" && bait.trim().length > 0;
}
