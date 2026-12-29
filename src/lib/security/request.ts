import { getOptionalEnv } from "../utils/env.ts";

function originOf(value: string | null): string | null {
  if (!value) {
    return null;
  }

  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

export function readClientIp(request: Request): string {
  // Cloudflare Workers sets cf-connecting-ip from the connecting socket.
  const cloudflare = request.headers.get("cf-connecting-ip")?.trim();
  if (cloudflare) {
    return cloudflare;
  }

  // Vercel's own forwarded-for: set by the platform from the connecting
  // socket, so it cannot be spoofed by the request.
  const vercel = request.headers.get("x-vercel-forwarded-for");
  if (vercel) {
    const first = vercel.split(",")[0]?.trim();
    if (first) {
      return first;
    }
  }

  // Reverse-proxy fallback: first entry in x-forwarded-for.
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) {
      return first;
    }
  }

  return request.headers.get("x-real-ip") ?? "unknown";
}

export function isSameOrigin(request: Request): boolean {
  const requestOrigin = new URL(request.url).origin;
  const siteOrigin = originOf(getOptionalEnv("SITE_URL") ?? null);
  const headerOrigin = originOf(request.headers.get("origin")) ?? originOf(request.headers.get("referer"));

  if (!headerOrigin) {
    return false;
  }

  return headerOrigin === requestOrigin || (siteOrigin !== null && headerOrigin === siteOrigin);
}

export function jsonError(message: string, status: number): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store"
    }
  });
}

export function sanitizeRedirectTarget(path: string): string {
  if (!path || typeof path !== "string") {
    return "/";
  }

  const trimmed = path.trim().replace(/[\r\n\0]/g, "");

  if (!trimmed.startsWith("/")) {
    return "/";
  }

  try {
    // Validate that constructing a URL with a dummy base origin remains on the same origin.
    // This catches protocol-relative URLs (//evil.com), backslash tricks (/\evil.com),
    // and scheme-relative or domain-escaping paths.
    const dummyOrigin = "http://localhost";
    const parsed = new URL(trimmed, dummyOrigin);

    if (parsed.origin !== dummyOrigin) {
      return "/";
    }

    return parsed.pathname + parsed.search + parsed.hash;
  } catch {
    return "/";
  }
}

export function redirectTo(path: string, status = 303): Response {
  const safePath = sanitizeRedirectTarget(path);
  return new Response(null, {
    status,
    headers: {
      Location: safePath,
      "Cache-Control": "no-store"
    }
  });
}

export async function readFormData(request: Request): Promise<FormData | null> {
  try {
    return await request.formData();
  } catch {
    return null;
  }
}

const OPAQUE_TOKEN_PATTERN = /^[a-zA-Z0-9_-]+$/;

export function isValidOpaqueToken(token: string, maxLength = 256): boolean {
  return token.length > 0 && token.length <= maxLength && OPAQUE_TOKEN_PATTERN.test(token);
}
