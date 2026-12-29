import assert from "node:assert/strict";
import { resolve } from "node:path";
import test, { after, beforeEach } from "node:test";
import { createServer } from "vite";
import { getSessionDbState, resetSessionDb } from "./fixtures/sessionDb.mjs";

// Load the real session module through the project's Vite pipeline. Only the
// database client is replaced; envDir stays false so no developer or
// production .env is read.
const server = await createServer({
  configFile: false,
  envDir: false,
  resolve: {
    alias: [
      {
        find: "@/lib/db/client",
        replacement: resolve("tests/fixtures/sessionDb.mjs"),
      },
      { find: "@", replacement: resolve("src") },
    ],
  },
  server: { middlewareMode: true, hmr: false },
});

const ENV_KEYS = ["ADMIN_EMAILS", "PUBLIC_KIT_DEMO_MODE", "RESEND_API_KEY", "ORDER_FROM_EMAIL"];
const originalEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));

after(async () => {
  await server.close();
  for (const key of ENV_KEYS) {
    if (originalEnv[key] === undefined) delete process.env[key];
    else process.env[key] = originalEnv[key];
  }
});

const { revokeSession } = await server.ssrLoadModule("/src/lib/auth/session.ts");

function setEnv(values) {
  for (const key of ENV_KEYS) delete process.env[key];
  for (const [key, value] of Object.entries(values)) process.env[key] = value;
}

beforeEach(() => {
  resetSessionDb();
  setEnv({});
});

function revokeQueries() {
  return getSessionDbState().queries;
}

test("a missing or empty token issues no SQL", async () => {
  await revokeSession(undefined);
  await revokeSession("");

  assert.equal(revokeQueries().length, 0);
});

test("revoke SQL only accepts a customer row or an allowlisted admin row as source", async () => {
  setEnv({ ADMIN_EMAILS: "boss@example.test" });

  await revokeSession("presented-token");

  const queries = revokeQueries();
  assert.equal(queries.length, 1, "logout must stay a single statement");
  const { text, values } = queries[0];

  assert.match(text, /update\s+sessions/i);
  assert.match(text, /revoked_at\s+is\s+null/i);
  assert.match(text, /expires_at\s*>\s*now\(\)/i);
  assert.match(text, /role\s*=\s*'customer'/i);
  assert.match(text, /role\s*=\s*'admin'/i);
  assert.match(text, /lower\(email\)\s*=\s*any\(\?::text\[\]\)/i);
  assert.match(text, /limit\s+1/i);

  const adminList = values.find((value) => Array.isArray(value));
  assert.deepEqual(adminList, ["boss@example.test"]);
});

test("ADMIN_EMAILS is trimmed, lowercased and deduplicated before binding", async () => {
  setEnv({ ADMIN_EMAILS: " Boss@Example.TEST , ops@Example.test,,boss@example.test " });

  await revokeSession("presented-token");

  const adminList = revokeQueries()[0].values.find((value) => Array.isArray(value));
  assert.deepEqual(adminList, ["boss@example.test", "ops@example.test"]);
});

test("the fixed demo admin is allowlisted only while the demo bypass is enabled", async () => {
  setEnv({ PUBLIC_KIT_DEMO_MODE: "true" });
  await revokeSession("presented-token");
  assert.deepEqual(
    revokeQueries()[0].values.find((value) => Array.isArray(value)),
    ["admin@kit.demo"],
  );

  resetSessionDb();
  setEnv({});
  await revokeSession("presented-token");
  assert.deepEqual(
    revokeQueries()[0].values.find((value) => Array.isArray(value)),
    [],
    "the demo admin must not be allowlisted while the bypass is off",
  );

  resetSessionDb();
  setEnv({ ADMIN_EMAILS: "boss@example.test" });
  await revokeSession("presented-token");
  assert.deepEqual(
    revokeQueries()[0].values.find((value) => Array.isArray(value)),
    ["boss@example.test"],
  );
});

test("a configured inbox disables the demo bypass and its admin authority", async () => {
  setEnv({
    PUBLIC_KIT_DEMO_MODE: "true",
    RESEND_API_KEY: "re_test_key",
    ORDER_FROM_EMAIL: "orders@example.test",
  });

  await revokeSession("presented-token");

  const adminList = revokeQueries()[0].values.find((value) => Array.isArray(value));
  assert.deepEqual(adminList, [], "real email delivery must kill the demo identity");
});
