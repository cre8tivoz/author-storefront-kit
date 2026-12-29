import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import test, { after } from 'node:test';
import { createServer } from 'vite';

// Load the actual Astro/Vite modules, including import.meta.env and @ aliases.
// envDir=false keeps developer/production .env files out of these unit tests.
const server = await createServer({
  configFile: false,
  envDir: false,
  resolve: { alias: { '@': resolve('src') } },
  server: { middlewareMode: true, hmr: false },
});
after(() => server.close());
const { enforceRateLimit, isRateLimitConfigurationError } =
  await server.ssrLoadModule('/src/lib/security/rateLimit.ts');
const { hashClientKey } = await server.ssrLoadModule('/src/lib/security/hash.ts');
const keys = ['CLIENT_KEY_HASH_SECRET', 'POSTGRES_URL', 'POSTGRES_PRISMA_URL', 'POSTGRES_URL_NON_POOLING'];
const original = new Map(keys.map((key) => [key, process.env[key]]));
after(() => {
  for (const [key, value] of original) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});
const input = { bucket: 'configuration-regression', key: '127.0.0.1', limit: 1, windowMs: 1000 };
function clearConfiguration() {
  for (const key of keys) delete process.env[key];
}

test('missing hash secret fails closed even when every database URL is missing', async () => {
  clearConfiguration();
  await assert.rejects(enforceRateLimit(input), (error) => {
    assert.equal(isRateLimitConfigurationError(error), true);
    assert.equal(error.name, 'ClientKeyHashSecretMissingError');
    return true;
  });
});

test('missing hash secret fails closed before connecting to a configured database', async () => {
  clearConfiguration();
  process.env.POSTGRES_URL = 'postgres://unit-test:unit-test@127.0.0.1:1/unit-test';
  await assert.rejects(enforceRateLimit(input), (error) => {
    assert.equal(isRateLimitConfigurationError(error), true);
    return true;
  });
});

test('a configured secret preserves the distinct advisory database-configuration error', async () => {
  clearConfiguration();
  process.env.CLIENT_KEY_HASH_SECRET = 'test-only-not-a-production-secret';
  await assert.rejects(enforceRateLimit(input), (error) => {
    assert.equal(isRateLimitConfigurationError(error), false);
    assert.match(error.message, /Postgres connection string is required/);
    return true;
  });
});

test('hashes are stable within a key and change with a different private key', () => {
  clearConfiguration();
  process.env.CLIENT_KEY_HASH_SECRET = 'first-test-only-key';
  const first = hashClientKey('client');
  assert.match(first, /^[a-f0-9]{64}$/);
  assert.equal(hashClientKey('client'), first);
  process.env.CLIENT_KEY_HASH_SECRET = 'second-test-only-key';
  assert.notEqual(hashClientKey('client'), first);
});
