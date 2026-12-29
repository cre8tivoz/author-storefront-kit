import assert from "node:assert/strict";
import { resolve } from "node:path";
import test, { after, beforeEach } from "node:test";
import { createServer } from "vite";
import { getAdminAuthDbState, resetAdminAuthDb } from "./fixtures/adminAuthDb.mjs";

// Load the real module through the project's Astro/Vite pipeline. The audit
// database module is replaced with a deterministic in-memory fixture; envDir
// stays false so no developer/production .env is read.
const server = await createServer({
  configFile: false,
  envDir: false,
  resolve: {
    alias: [
      {
        find: "@/lib/db/client",
        replacement: resolve("tests/fixtures/adminAuthDb.mjs"),
      },
      { find: "@", replacement: resolve("src") },
    ],
  },
  server: { middlewareMode: true, hmr: false },
});

const originalSecret = process.env.CLIENT_KEY_HASH_SECRET;
after(async () => {
  await server.close();
  if (originalSecret === undefined) delete process.env.CLIENT_KEY_HASH_SECRET;
  else process.env.CLIENT_KEY_HASH_SECRET = originalSecret;
});

const { recordAdminAuthEvent } = await server.ssrLoadModule("/src/lib/db/adminAuthEvents.ts");
const { hashClientKey } = await server.ssrLoadModule("/src/lib/security/hash.ts");

const request = (headers = {}) =>
  new Request("https://example.test/api/admin/session", { method: "POST", headers });

beforeEach(() => {
  process.env.CLIENT_KEY_HASH_SECRET = "test-only-admin-audit-secret";
  resetAdminAuthDb("ok");
});

function captureErrors() {
  const errors = [];
  const original = console.error;
  console.error = (...args) => errors.push(args);
  return { errors, restore: () => (console.error = original) };
}

test("successful record sets a transaction-local 1000ms statement timeout before a parameterised insert", async () => {
  await recordAdminAuthEvent({
    event: "succeeded",
    request: request({
      "x-vercel-forwarded-for": "203.0.113.7",
      "user-agent": "unit-test-agent",
    }),
    email: "reader@example.test",
  });

  const { queries, begins } = getAdminAuthDbState();
  assert.equal(begins, 1);
  assert.equal(queries.length, 2);

  const [timeout, insert] = queries;
  assert.match(timeout.text, /set_config\('statement_timeout', \?, true\)/);
  assert.deepEqual(timeout.values, ["1000"]);

  assert.match(insert.text, /insert into admin_auth_events \(event, email, ip_hash, user_agent\)/);
  assert.deepEqual(insert.values, [
    "succeeded",
    "reader@example.test",
    hashClientKey("203.0.113.7"),
    "unit-test-agent",
  ]);
  // Values travel as bind parameters, never interpolated into the SQL text.
  assert.doesNotMatch(insert.text, /reader@example\.test|203\.0\.113\.7|unit-test-agent/);
});

test("user agent is capped at 512 characters", async () => {
  await recordAdminAuthEvent({
    event: "issued",
    request: request({ "x-real-ip": "198.51.100.9", "user-agent": "u".repeat(600) }),
  });

  const insert = getAdminAuthDbState().queries.at(-1);
  assert.equal(insert.values[3].length, 512);
  assert.equal(insert.values[3], "u".repeat(512));
});

test("unknown client address stores a null ip hash", async () => {
  await recordAdminAuthEvent({ event: "failed", request: request() });

  const insert = getAdminAuthDbState().queries.at(-1);
  assert.equal(insert.values[2], null);
});

test("hash failure still records the event with a null ip hash", async () => {
  delete process.env.CLIENT_KEY_HASH_SECRET;
  await recordAdminAuthEvent({
    event: "failed",
    request: request({ "x-real-ip": "198.51.100.10" }),
    email: "reader@example.test",
  });

  const insert = getAdminAuthDbState().queries.at(-1);
  assert.equal(insert.values[2], null);
  assert.equal(insert.values[1], "reader@example.test");
});

test("getAuditDb failures are logged and swallowed", async () => {
  resetAdminAuthDb("getDbThrows");
  const capture = captureErrors();
  try {
    await assert.doesNotReject(
      recordAdminAuthEvent({ event: "succeeded", request: request({ "x-real-ip": "198.51.100.11" }) })
    );
  } finally {
    capture.restore();
  }

  assert.equal(capture.errors.length, 1);
  assert.match(capture.errors[0][0], /admin sign-in audit write failed/);
  assert.match(capture.errors[0][1].message, /simulated audit database unavailable/);
});

test("insert rejections are logged and swallowed", async () => {
  resetAdminAuthDb("insertRejects");
  const capture = captureErrors();
  try {
    await assert.doesNotReject(
      recordAdminAuthEvent({ event: "issued", request: request({ "x-real-ip": "198.51.100.12" }) })
    );
  } finally {
    capture.restore();
  }

  assert.equal(capture.errors.length, 1);
  assert.match(capture.errors[0][1].message, /simulated insert rejection/);
});

test(
  "a never-settling audit transaction returns after the real one second deadline",
  { timeout: 5000 },
  async () => {
    resetAdminAuthDb("hang");
    const capture = captureErrors();
    const started = performance.now();
    try {
      await recordAdminAuthEvent({
        event: "succeeded",
        request: request({ "x-real-ip": "198.51.100.13" }),
      });
    } finally {
      capture.restore();
    }
    const elapsed = performance.now() - started;

    // Node timers can fire just below their requested wall-clock delay.
    assert.ok(elapsed >= 990, `returned before the deadline tolerance (${elapsed.toFixed(0)}ms)`);
    assert.equal(capture.errors.length, 1);
    assert.match(capture.errors[0][1].message, /exceeded 1000ms/);
  }
);
