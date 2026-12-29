import { getAuditDb } from "@/lib/db/client";
import { hashClientKey } from "@/lib/security/hash";
import { readClientIp } from "@/lib/security/request";

export type AdminAuthEvent = "issued" | "succeeded" | "failed";

const USER_AGENT_MAX_LENGTH = 512;
const AUDIT_WRITE_TIMEOUT_MS = 1000;

/**
 * Store the client address in the same keyed form the rate limiter uses, so
 * the audit table never holds a raw IP and cannot be joined to one.
 */
function hashClientIp(request: Request): string | null {
  const ip = readClientIp(request);
  if (ip === "unknown") {
    return null;
  }

  try {
    return hashClientKey(ip);
  } catch {
    /* An unavailable hash must not hide the event. */
    return null;
  }
}

/**
 * Stop waiting for the insert after a fixed deadline. Sign-in must not hang on
 * a slow connection or wait in the audit queue. PostgreSQL separately limits
 * the time spent executing the insert, including time spent waiting on locks.
 */
async function writeWithDeadline(query: PromiseLike<unknown>): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    await Promise.race([
      query,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`audit write exceeded ${AUDIT_WRITE_TIMEOUT_MS}ms`)),
          AUDIT_WRITE_TIMEOUT_MS
        );
      })
    ]);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

/**
 * Audit write failures are logged and swallowed. Rejected links carry no
 * email, so the caller leaves it unset and the database stores SQL NULL.
 */
export async function recordAdminAuthEvent(input: {
  event: AdminAuthEvent;
  request: Request;
  email?: string;
}): Promise<void> {
  try {
    const userAgent =
      input.request.headers.get("user-agent")?.slice(0, USER_AGENT_MAX_LENGTH) ?? null;
    const ipHash = hashClientIp(input.request);
    const sql = getAuditDb();
    await writeWithDeadline(sql.begin(async (tx) => {
      // Keep the setting on the same backend as the insert, even with transaction pooling.
      const txSql = tx as unknown as typeof sql;
      await txSql`select set_config('statement_timeout', ${String(AUDIT_WRITE_TIMEOUT_MS)}, true)`;
      await txSql`
        insert into admin_auth_events (event, email, ip_hash, user_agent)
        values (${input.event}, ${input.email ?? null}, ${ipHash}, ${userAgent})
      `;
    }));
  } catch (error) {
    console.error("[auth] admin sign-in audit write failed", {
      event: input.event,
      message: error instanceof Error ? error.message : String(error)
    });
  }
}
