import { DEMO_ADMIN_EMAIL, isKitDemoAuthBypassEnabled } from "@/lib/auth/demo";
import { getDb } from "@/lib/db/client";
import { randomToken, sha256Hex } from "@/lib/security/hash";
import { getOptionalEnv } from "@/lib/utils/env";

export type SessionRole = "admin" | "customer";
export type SessionRecord = {
  email: string;
  role: SessionRole;
};

export const SESSION_COOKIE = "author_kit_session";
const MAGIC_LINK_TTL_MS = 15 * 60 * 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * `ADMIN_EMAILS` is the only source of studio authority. The notification
 * inbox (`ADMIN_NOTIFICATION_EMAIL`) is an operational address and must never
 * double as a login.
 */
export function parseAdminEmails(): string[] {
  const raw = getOptionalEnv("ADMIN_EMAILS") ?? "";
  return raw
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
}

export function isAdminEmail(email: string): boolean {
  return parseAdminEmails().includes(email.trim().toLowerCase());
}

/**
 * Re-derive admin authority on every request instead of trusting the role
 * frozen into the session row, so removing an address from `ADMIN_EMAILS`
 * revokes its live sessions. The fixed kit-demo admin stays valid only while
 * the demo bypass itself is enabled.
 */
function hasAdminAuthority(email: string): boolean {
  if (isAdminEmail(email)) {
    return true;
  }

  return isKitDemoAuthBypassEnabled() && email.trim().toLowerCase() === DEMO_ADMIN_EMAIL;
}

function isSessionRole(value: string): value is SessionRole {
  return value === "admin" || value === "customer";
}

export async function customerHasPurchases(email: string): Promise<boolean> {
  const sql = getDb();
  const [row] = await sql<[{ exists: boolean }]>`
    select exists(
      select 1 from orders where lower(customer_email) = ${email}
      union
      select 1 from download_entitlements where lower(customer_email) = ${email}
    ) as exists
  `;

  return Boolean(row?.exists);
}

export async function resolveMagicLinkPurpose(email: string): Promise<SessionRole | null> {
  if (isAdminEmail(email)) {
    return "admin";
  }

  if (await customerHasPurchases(email)) {
    return "customer";
  }

  return null;
}

export async function createMagicLink(email: string, purpose: SessionRole): Promise<string> {
  const sql = getDb();
  const rawToken = randomToken();
  const tokenHash = sha256Hex(rawToken);
  const expiresAt = new Date(Date.now() + MAGIC_LINK_TTL_MS).toISOString();

  await sql`
    insert into magic_link_tokens (email, purpose, token_hash, expires_at)
    values (${email}, ${purpose}, ${tokenHash}, ${expiresAt})
  `;

  return rawToken;
}

export async function consumeMagicLink(rawToken: string): Promise<SessionRecord | null> {
  const sql = getDb();
  const tokenHash = sha256Hex(rawToken);
  const [row] = await sql<[{ email: string; purpose: string }]>`
    update magic_link_tokens
    set used_at = now()
    where token_hash = ${tokenHash}
      and used_at is null
      and expires_at > now()
    returning email, purpose
  `;

  if (!row || !isSessionRole(row.purpose)) {
    return null;
  }

  return {
    email: row.email,
    role: row.purpose
  };
}

export async function createSession(email: string, role: SessionRole): Promise<string> {
  const sql = getDb();
  const rawToken = randomToken();
  const tokenHash = sha256Hex(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

  await sql`
    insert into sessions (email, role, token_hash, expires_at)
    values (${email}, ${role}, ${tokenHash}, ${expiresAt})
  `;

  return rawToken;
}

export async function getSession(rawToken: string | undefined): Promise<SessionRecord | null> {
  if (!rawToken) {
    return null;
  }

  const sql = getDb();
  const tokenHash = sha256Hex(rawToken);
  const [row] = await sql<[{ email: string; role: string }]>`
    select email, role
    from sessions
    where token_hash = ${tokenHash}
      and revoked_at is null
      and expires_at > now()
    limit 1
  `;

  if (!row || !isSessionRole(row.role)) {
    return null;
  }

  if (row.role === "admin" && !hasAdminAuthority(row.email)) {
    return null;
  }

  return {
    email: row.email,
    role: row.role
  };
}

/**
 * The admin addresses that still carry live authority, in the same form
 * `hasAdminAuthority` checks them: configured admins plus the fixed kit-demo
 * admin only while the demo bypass is actually enabled.
 */
function adminAuthorityEmails(): string[] {
  const allowed = new Set(parseAdminEmails());
  if (isKitDemoAuthBypassEnabled()) {
    allowed.add(DEMO_ADMIN_EMAIL);
  }

  return [...allowed];
}

/**
 * Revoke every live session for the email that owns the presented token, not
 * only the token used to log out. A stolen copy of another session for the
 * same address stops working at its next request. A token that is absent,
 * already revoked, or expired matches no email and changes nothing.
 *
 * The source row must carry the same authority `getSession` would grant: a
 * customer session, or an admin session whose address still appears in
 * `ADMIN_EMAILS` (or the demo admin while the bypass is on). Without that
 * guard a stale admin token could log out every session sharing its email,
 * including a new customer who signed up with the same address.
 */
export async function revokeSession(rawToken: string | undefined): Promise<void> {
  if (!rawToken) {
    return;
  }

  const sql = getDb();
  const tokenHash = sha256Hex(rawToken);
  const allowedAdminEmails = adminAuthorityEmails();
  await sql`
    update sessions
    set revoked_at = now()
    where revoked_at is null
      and expires_at > now()
      and lower(email) = (
        select lower(email)
        from sessions
        where token_hash = ${tokenHash}
          and revoked_at is null
          and expires_at > now()
          and (
            role = 'customer'
            or (role = 'admin' and lower(email) = any(${allowedAdminEmails}::text[]))
          )
        limit 1
      )
  `;
}

/**
 * `Secure` follows the build target, not SITE_URL: a production build behind a
 * proxy, or one with a mis-set SITE_URL, would otherwise drop the flag silently.
 * The flag stays off only for local development over http.
 */
function secureCookieSuffix(): string {
  return import.meta.env.PROD ? "; Secure" : "";
}

export function sessionCookieHeader(rawToken: string): string {
  const secure = secureCookieSuffix();
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);

  return `${SESSION_COOKIE}=${rawToken}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export function clearSessionCookieHeader(): string {
  const secure = secureCookieSuffix();
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

export function readSessionCookie(request: Request): string | undefined {
  const cookie = request.headers.get("cookie");
  if (!cookie) {
    return undefined;
  }

  const parts = cookie.split(";");
  for (const part of parts) {
    const [name, ...rest] = part.trim().split("=");
    if (name === SESSION_COOKIE) {
      return rest.join("=");
    }
  }

  return undefined;
}

export function loginPathFor(role: SessionRole): string {
  switch (role) {
    case "admin":
      return "/admin";
    case "customer":
      return "/library";
    default: {
      const _never: never = role;
      throw new Error(`Unhandled role: ${String(_never)}`);
    }
  }
}
