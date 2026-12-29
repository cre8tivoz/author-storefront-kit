import { AsyncLocalStorage } from "node:async_hooks";
import postgres, { type Sql } from "postgres";
import {
  getHyperdriveConnectionString,
  isCloudflareWorkersRuntime
} from "@/lib/platform/runtime";
import { getOptionalEnv } from "@/lib/utils/env";

type RequestDbStore = {
  main?: Sql;
  audit?: Sql;
};

const requestDbStorage = new AsyncLocalStorage<RequestDbStore>();

let sqlInstance: Sql | undefined;
let auditSqlInstance: Sql | undefined;

export async function runWithRequestDbScope<T>(fn: () => Promise<T>): Promise<T> {
  const store: RequestDbStore = {};
  return requestDbStorage.run(store, async () => {
    try {
      return await fn();
    } finally {
      await Promise.allSettled([
        store.main?.end({ timeout: 0 }),
        store.audit?.end({ timeout: 0 })
      ]);
    }
  });
}

function resolveDbTarget(): { url: string; useRequestScopedClient: boolean } {
  const hyperdriveUrl = getHyperdriveConnectionString();
  if (hyperdriveUrl) {
    return {
      url: hyperdriveUrl,
      useRequestScopedClient: true
    };
  }

  const url =
    getOptionalEnv("POSTGRES_URL") ??
    getOptionalEnv("POSTGRES_PRISMA_URL") ??
    getOptionalEnv("POSTGRES_URL_NON_POOLING");

  if (!url) {
    throw new Error("A Postgres connection string is required for order persistence.");
  }

  return {
    url,
    useRequestScopedClient: isCloudflareWorkersRuntime()
  };
}

function createVercelDb(url: string): Sql {
  return postgres(url, {
    max: 1,
    prepare: false
  });
}

function createCloudflareDb(url: string): Sql {
  return postgres(url, {
    max: 5,
    fetch_types: false,
    prepare: true
  });
}

export function getDb(): Sql {
  const { url, useRequestScopedClient } = resolveDbTarget();

  if (useRequestScopedClient) {
    const store = requestDbStorage.getStore();
    if (store) {
      return (store.main ??= createCloudflareDb(url));
    }
    return createCloudflareDb(url);
  }

  return (sqlInstance ??= createVercelDb(url));
}

// A slow audit write must not occupy the connection used by sign-in.
export function getAuditDb(): Sql {
  const { url, useRequestScopedClient } = resolveDbTarget();

  if (useRequestScopedClient) {
    const store = requestDbStorage.getStore();
    if (store) {
      return (store.audit ??= createCloudflareDb(url));
    }
    return createCloudflareDb(url);
  }

  return (auditSqlInstance ??= createVercelDb(url));
}
