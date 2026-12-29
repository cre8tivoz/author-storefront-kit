import { defineMiddleware } from "astro:middleware";
import { runWithRequestDbScope } from "@/lib/db/client";
import { initPlatformRuntime } from "@/lib/platform/runtime";

// Private surfaces: signed-in studio/library pages, sign-in, token-gated
// downloads and every API route. Middleware only runs for on-demand routes,
// which is exactly the set that can carry a reader's identity.
const PRIVATE_PREFIXES = ["/admin", "/library", "/login", "/download", "/api"];

const PRIVATE_HEADERS: Record<string, string> = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "same-origin",
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Permissions-Policy": "camera=(), geolocation=(), microphone=()"
};

function isPrivatePath(pathname: string): boolean {
  return PRIVATE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export const onRequest = defineMiddleware(async (context, next) => {
  await initPlatformRuntime();
  const response = await runWithRequestDbScope(() => next());

  if (!isPrivatePath(context.url.pathname)) {
    return response;
  }

  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(PRIVATE_HEADERS)) {
    // Routes that set a stricter referrer policy (no-referrer on token-bearing
    // download and verification responses) keep it; the baseline only fills
    // in a default for the ones that do not.
    if (name === "Referrer-Policy" && headers.has(name)) {
      continue;
    }
    headers.set(name, value);
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
});
