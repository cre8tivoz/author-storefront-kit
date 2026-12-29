import { getDb } from "@/lib/db/client";

export async function listEntitlementsForEmail(email: string) {
  const sql = getDb();
  return sql<
    Array<{
      id: string;
      file_key: string;
      status: string;
      download_count: number;
      max_downloads: number;
      title: string;
      product_slug: string;
    }>
  >`
    select
      de.id,
      de.file_key,
      de.status,
      de.download_count,
      de.max_downloads,
      oi.title,
      oi.product_slug
    from download_entitlements de
    join order_items oi on oi.id = de.order_item_id
    where lower(de.customer_email) = ${email}
    order by de.created_at desc
  `;
}

export async function getEntitlementForEmail(entitlementId: string, email: string) {
  const sql = getDb();
  const [row] = await sql<
    Array<{
      id: string;
      file_key: string;
      status: string;
      title: string;
      download_count: number;
      max_downloads: number;
    }>
  >`
    select de.id, de.file_key, de.status, oi.title, de.download_count, de.max_downloads
    from download_entitlements de
    join order_items oi on oi.id = de.order_item_id
    where de.id = ${entitlementId}
      and lower(de.customer_email) = ${email}
    limit 1
  `;

  return row ?? null;
}

export async function recordEbookUpload(input: {
  productSlug: string;
  fileKey: string;
  contentType: string;
  byteSize: number;
  uploadedBy: string;
}) {
  const sql = getDb();
  await sql`
    insert into ebook_uploads (product_slug, file_key, content_type, byte_size, uploaded_by)
    values (
      ${input.productSlug},
      ${input.fileKey},
      ${input.contentType},
      ${input.byteSize},
      ${input.uploadedBy}
    )
  `;
}

export async function listRecentUploads(limit = 20) {
  const sql = getDb();
  return sql<
    Array<{
      product_slug: string;
      file_key: string;
      byte_size: number;
      uploaded_by: string;
      created_at: string;
    }>
  >`
    select product_slug, file_key, byte_size, uploaded_by, created_at
    from ebook_uploads
    order by created_at desc
    limit ${limit}
  `;
}
