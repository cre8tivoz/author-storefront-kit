import { getDb } from "@/lib/db/client";

export async function insertWaitlistSignup(input: {
  email: string;
  productSlug: string;
  bookSlug: string;
  ipHash: string | null;
}): Promise<"inserted" | "duplicate"> {
  const sql = getDb();

  try {
    await sql`
      insert into waitlist_signups (email, product_slug, book_slug, ip_hash)
      values (${input.email}, ${input.productSlug}, ${input.bookSlug}, ${input.ipHash})
    `;
    return "inserted";
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("waitlist_signups_email_product_slug_key") || message.includes("duplicate")) {
      return "duplicate";
    }

    throw error;
  }
}

export async function listWaitlistSignups(limit = 100) {
  const sql = getDb();
  return sql<
    Array<{
      email: string;
      product_slug: string;
      book_slug: string;
      created_at: string;
    }>
  >`
    select email, product_slug, book_slug, created_at
    from waitlist_signups
    order by created_at desc
    limit ${limit}
  `;
}
