import {
  isValidOpaqueToken,
  readClientIp,
  readFormData,
  redirectTo,
  sanitizeRedirectTarget
} from "./request.ts";

function assertEqual(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) {
    throw new Error(`Assertion failed for ${message}: expected ${String(expected)}, got ${String(actual)}`);
  }
}

export async function runTests() {
  assertEqual(sanitizeRedirectTarget("/admin"), "/admin", "safe relative path");
  assertEqual(sanitizeRedirectTarget("/library?sent=1"), "/library?sent=1", "safe relative path with query");
  assertEqual(sanitizeRedirectTarget("//attacker.com"), "/", "protocol-relative URL");
  assertEqual(sanitizeRedirectTarget("https://attacker.com"), "/", "absolute HTTPS URL");
  assertEqual(sanitizeRedirectTarget("/\\attacker.com"), "/", "backslash bypass");
  assertEqual(sanitizeRedirectTarget("/library\r\nSet-Cookie: session=bad"), "/librarySet-Cookie:%20session=bad", "CRLF injection strip");

  const res = redirectTo("//attacker.com");
  assertEqual(res.status, 303, "redirectTo status");
  assertEqual(res.headers.get("Location"), "/", "redirectTo sanitized Location header");

  assertEqual(isValidOpaqueToken("a1b2c3d4e5f6"), true, "valid hex token");
  assertEqual(isValidOpaqueToken("abc_DEF-123"), true, "valid base64url token");
  assertEqual(isValidOpaqueToken(""), false, "empty token");
  assertEqual(isValidOpaqueToken("../etc/passwd"), false, "path traversal token");
  assertEqual(isValidOpaqueToken("a".repeat(257)), false, "oversized token");

  const cfReq = new Request("https://example.com/api/test", {
    headers: {
      "cf-connecting-ip": "203.0.113.10",
      "x-forwarded-for": "198.51.100.1"
    }
  });
  assertEqual(readClientIp(cfReq), "203.0.113.10", "Cloudflare cf-connecting-ip takes precedence");

  const vercelReq = new Request("https://example.com/api/test", {
    headers: {
      "x-vercel-forwarded-for": "198.51.100.22, 10.0.0.1",
      "x-forwarded-for": "198.51.100.99"
    }
  });
  assertEqual(readClientIp(vercelReq), "198.51.100.22", "Vercel forwarded header takes precedence over generic x-forwarded-for");

  const badFormReq = new Request("https://example.com/api/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ hello: "world" })
  });
  assertEqual(await readFormData(badFormReq), null, "non-form request returns null");
}

await runTests();
