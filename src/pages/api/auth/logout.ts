import type { APIRoute } from "astro";
import { clearSessionCookieHeader, readSessionCookie, revokeSession } from "@/lib/auth/session";
import { isSameOrigin, jsonError, redirectTo } from "@/lib/security/request";

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  if (!isSameOrigin(request)) {
    return jsonError("Invalid request origin.", 403);
  }

  await revokeSession(readSessionCookie(request));
  const response = redirectTo("/");
  response.headers.append("Set-Cookie", clearSessionCookieHeader());
  return response;
};
