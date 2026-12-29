import { getDb } from "@/lib/db/client";
import { ClientKeyHashSecretMissingError, hashClientKey } from "@/lib/security/hash";

export type RateLimitResult = { ok: true } | { ok: false; retryAfterSeconds: number };

/**
 * The rate limiter is deliberately advisory when its table is unavailable, but
 * a missing hashing secret is a deployment error. Callers that swallow rate
 * limit failures must surface this one and fail closed.
 */
export function isRateLimitConfigurationError(error: unknown): boolean {
  return error instanceof ClientKeyHashSecretMissingError;
}

export async function enforceRateLimit(input: {
  bucket: string;
  key: string;
  limit: number;
  windowMs: number;
}): Promise<RateLimitResult> {
  const keyHash = hashClientKey(input.key);
  const sql = getDb();
  const windowStart = new Date(Date.now() - input.windowMs).toISOString();
  const retryAfterSeconds = Math.ceil(input.windowMs / 1000);

  // Run expired event cleanup probabilistically (5% of requests). Awaiting
  // inside try/catch ensures Cloudflare Workers does not drop or abort the
  // query when the request-scoped DB connection closes.
  if (Math.random() < 0.05) {
    try {
      await sql`
        delete from rate_limit_events
        where created_at < now() - interval '2 days'
      `;
    } catch {
      /* Best-effort cleanup */
    }
  }

  // The count and the insert must not be interleaved with another request for
  // the same bucket+key: a bare "select count(*) then insert" lets parallel
  // requests both see a count below the limit and both proceed. Serialise the
  // pair with a transaction-scoped advisory lock so the limit holds under load.
  const result = await sql.begin(async (tx) => {
    // postgres.js types the transaction handle without its call signature, so
    // assert the same tagged-template type the pooled client has.
    const txSql = tx as unknown as typeof sql;

    await txSql`select pg_advisory_xact_lock(hashtext(${`${input.bucket}:${keyHash}`}))`;

    const [countRow] = await txSql<[{ count: string }]>`
      select count(*)::text as count
      from rate_limit_events
      where bucket = ${input.bucket}
        and key_hash = ${keyHash}
        and created_at >= ${windowStart}
    `;

    const count = Number(countRow?.count ?? "0");
    if (count >= input.limit) {
      return { ok: false, retryAfterSeconds } satisfies RateLimitResult;
    }

    // `now()` is the transaction start, so a lock wait would backdate the
    // event and let it expire early. `clock_timestamp()` is the real insert
    // time and keeps the window honest.
    await txSql`
      insert into rate_limit_events (bucket, key_hash, created_at)
      values (${input.bucket}, ${keyHash}, clock_timestamp())
    `;

    return { ok: true } satisfies RateLimitResult;
  });

  return result;
}
