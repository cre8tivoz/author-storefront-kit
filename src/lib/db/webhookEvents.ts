import { randomUUID } from "node:crypto";
import { getDb } from "@/lib/db/client";

// A claim left in "processing" this long is treated as a crashed run and can
// be taken over by Stripe's next retry. Well above the function timeout, so
// the original run is gone by then; the lease checks below cover the rest.
const STALE_CLAIM_SECONDS = 15 * 60;

/*
 * Claim lifecycle (one row per Stripe event):
 *
 *   processing ──(complete)──▶ done
 *
 * "processing": order/entitlement writes, all idempotent. Safe to retry or
 *   take over when stale.
 * "done": fully fulfilled. Never re-entered, so entitlements and counters
 *   are minted once, no matter how many times Stripe redelivers the event.
 */

export type WebhookClaim =
  | { status: "claimed"; leaseId: string }
  | { status: "duplicate" }
  | { status: "in_progress" }
  | { status: "unavailable" };

/**
 * Claims a Stripe event so it is fulfilled once. Only the first delivery
 * (or a retry after a failed or crashed "processing" run) gets "claimed",
 * with a lease id that proves ownership.
 *
 * - "duplicate": already fulfilled. Return 2xx; Stripe stops retrying.
 * - "in_progress": another run is working on it. Return 5xx so Stripe retries.
 * - "unavailable": the claim table couldn't be reached. Return 5xx so Stripe
 *   retries; the payment itself is already taken by Stripe.
 */
export async function claimWebhookEvent(key: string, eventType: string): Promise<WebhookClaim> {
  const leaseId = randomUUID();
  try {
    const sql = getDb();
    const rows = await sql`
      insert into stripe_webhook_events (event_id, event_type, lease_id)
      values (${key}, ${eventType}, ${leaseId})
      on conflict (event_id) do update
        set status = 'processing', claimed_at = now(), lease_id = excluded.lease_id
      where stripe_webhook_events.status = 'processing'
        and stripe_webhook_events.claimed_at < now() - make_interval(secs => ${STALE_CLAIM_SECONDS})
      returning event_id
    `;
    if (rows.length > 0) {
      return { status: "claimed", leaseId };
    }
    const [existing] = await sql<[{ status: string; stale: boolean }?]>`
      select status,
        claimed_at < now() - make_interval(secs => ${STALE_CLAIM_SECONDS}) as stale
      from stripe_webhook_events
      where event_id = ${key}
    `;
    if (existing?.status === "done" || (existing?.status === "processing" && existing.stale)) {
      return { status: "duplicate" };
    }
    // Fresh "processing"/"done", or a row released between the two
    // statements: treat as busy so Stripe retries.
    return { status: "in_progress" };
  } catch (error) {
    console.error("[stripe-webhook] claim unavailable", {
      key,
      message: error instanceof Error ? error.message : String(error)
    });
    return { status: "unavailable" };
  }
}

/**
 * Marks the event done. Retried once; if it still fails the row stays in
 * "processing", goes stale, and the next Stripe retry takes it over — the
 * inserts are idempotent, so that is safe.
 */
export async function completeWebhookEvent(key: string, leaseId: string): Promise<void> {
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const sql = getDb();
      await sql`
        update stripe_webhook_events
        set status = 'done', completed_at = now()
        where event_id = ${key} and lease_id = ${leaseId}
      `;
      return;
    } catch (error) {
      console.error("[stripe-webhook] complete failed", {
        key,
        attempt,
        message: error instanceof Error ? error.message : String(error)
      });
    }
  }
}

/** Releases our "processing" claim after a failed run so Stripe's retry can fulfil it. */
export async function releaseWebhookEvent(key: string, leaseId: string): Promise<void> {
  try {
    const sql = getDb();
    await sql`
      delete from stripe_webhook_events
      where event_id = ${key} and lease_id = ${leaseId} and status = 'processing'
    `;
  } catch (error) {
    console.error("[stripe-webhook] release failed", {
      key,
      message: error instanceof Error ? error.message : String(error)
    });
  }
}
