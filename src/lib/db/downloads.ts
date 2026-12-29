import { getDb } from "@/lib/db/client";

/**
 * One entitlement per order item and file, ever (unique index from sql/005).
 * A bundle can carry more than one file, so the order item alone is not unique.
 * On a webhook redelivery this returns the existing row's id, unchanged, so
 * the retry can still mint a download token against the same entitlement.
 * The download counter and expiry are never reset here.
 *
 * The insert names no conflict target on purpose. That keeps this writer
 * working on a database that has not run sql/005 yet (old per-order-item
 * index) as well as one that has, so the code can deploy before the
 * migration. Before 005, a second file on the same order item conflicts with
 * the old index, finds no row for its file key and throws; the webhook
 * releases its claim and Stripe retries once the migration is applied.
 */
export async function insertEntitlement(input: {
  orderId: string;
  orderItemId: string;
  customerEmail: string;
  fileKey: string;
  expiresAt?: string | null;
  maxDownloads?: number;
}) {
  const sql = getDb();
  const [inserted] = await sql<[{ id: string }?]>`
    insert into download_entitlements (
      order_id,
      order_item_id,
      customer_email,
      file_key,
      expires_at,
      max_downloads
    ) values (
      ${input.orderId},
      ${input.orderItemId},
      ${input.customerEmail},
      ${input.fileKey},
      ${input.expiresAt ?? null},
      ${input.maxDownloads ?? 5}
    )
    on conflict do nothing
    returning id
  `;

  if (inserted) {
    return inserted;
  }

  const [existing] = await sql<[{ id: string }?]>`
    select id
    from download_entitlements
    where order_item_id = ${input.orderItemId}
      and file_key = ${input.fileKey}
    limit 1
  `;

  return existing;
}

export async function getEntitlementByTokenHash(tokenHash: string) {
  const sql = getDb();
  const [row] = await sql<
    [
      {
        token_id: string;
        entitlement_id: string;
        token_status: string;
        token_expires_at: string;
        entitlement_status: string;
        file_key: string;
        max_downloads: number;
        download_count: number;
        entitlement_expires_at: string | null;
      }?
    ]
  >`
    select
      dt.id as token_id,
      de.id as entitlement_id,
      dt.status as token_status,
      dt.expires_at as token_expires_at,
      de.status as entitlement_status,
      de.file_key,
      de.max_downloads,
      de.download_count,
      de.expires_at as entitlement_expires_at
    from download_tokens dt
    join download_entitlements de on de.id = dt.entitlement_id
    where dt.token_hash = ${tokenHash}
    limit 1
  `;

  return row;
}

/**
 * Consumes one download from the entitlement's cap.
 *
 * The cap is enforced in the UPDATE itself (`download_count < max_downloads`) so
 * two concurrent downloads cannot both pass a prior read and exceed the limit.
 * Returns false when the cap is already reached, in which case nothing is used.
 */
export async function markDownloadUsed(tokenId: string, entitlementId: string): Promise<boolean> {
  const sql = getDb();

  // The count and the timestamp must commit together: if the timestamp write
  // failed after the increment committed, the last allowance would be spent
  // without the file ever being served. A throw inside the callback rolls the
  // increment back.
  return sql.begin(async (tx) => {
    // postgres.js types the transaction handle without its call signature, so
    // assert the same tagged-template type the pooled client has.
    const txSql = tx as unknown as typeof sql;

    const [row] = await txSql<[{ download_count: number }?]>`
      update download_entitlements
      set download_count = download_count + 1,
          updated_at = now()
      where id = ${entitlementId}
        and download_count < max_downloads
      returning download_count
    `;

    if (!row) {
      return false;
    }

    await txSql`
      update download_tokens
      set last_used_at = now()
      where id = ${tokenId}
    `;

    return true;
  });
}

export async function insertDownloadToken(input: {
  entitlementId: string;
  tokenHash: string;
  expiresAt: string;
}) {
  const sql = getDb();
  const [row] = await sql<[{ id: string }]>`
    insert into download_tokens (
      entitlement_id,
      token_hash,
      expires_at
    ) values (
      ${input.entitlementId},
      ${input.tokenHash},
      ${input.expiresAt}
    )
    returning id
  `;

  return row;
}
