export interface R2BucketLike {
  put(
    key: string,
    value: Uint8Array | ArrayBuffer | ReadableStream | string,
    options?: { httpMetadata?: { contentType?: string } }
  ): Promise<unknown>;
  get(key: string): Promise<{
    body: ReadableStream<Uint8Array>;
    httpMetadata?: { contentType?: string };
  } | null>;
}

export interface HyperdriveLike {
  connectionString: string;
}

export type CloudflareWorkerEnv = Record<string, unknown> & {
  EBOOKS_BUCKET?: R2BucketLike;
  HYPERDRIVE?: HyperdriveLike;
};

let cachedEnv: CloudflareWorkerEnv | null | undefined;
let envLoadPromise: Promise<CloudflareWorkerEnv | null> | undefined;

export async function loadCloudflareEnv(): Promise<CloudflareWorkerEnv | null> {
  if (cachedEnv !== undefined) {
    return cachedEnv;
  }

  if (!envLoadPromise) {
    envLoadPromise = (async () => {
      try {
        const mod = "cloudflare:workers";
        const cf = (await import(/* @vite-ignore */ mod)) as { env?: CloudflareWorkerEnv };
        cachedEnv = cf?.env ?? null;
      } catch {
        cachedEnv = null;
      }

      return cachedEnv;
    })();
  }

  return envLoadPromise;
}

export function getLoadedCloudflareEnv(): CloudflareWorkerEnv | null {
  return cachedEnv ?? null;
}

export async function initCloudflareEnv(): Promise<CloudflareWorkerEnv | null> {
  return loadCloudflareEnv();
}

export async function initPlatformRuntime(): Promise<void> {
  await initCloudflareEnv();
}

export function getCloudflareEnv(): CloudflareWorkerEnv | null {
  return getLoadedCloudflareEnv();
}

export async function getR2Bucket(): Promise<R2BucketLike | null> {
  const env = await loadCloudflareEnv();
  return env?.EBOOKS_BUCKET ?? null;
}

export function getHyperdriveConnectionString(): string | undefined {
  const connectionString = getCloudflareEnv()?.HYPERDRIVE?.connectionString;
  return typeof connectionString === "string" && connectionString.length > 0
    ? connectionString
    : undefined;
}

export function isCloudflareWorkersRuntime(): boolean {
  return (
    getCloudflareEnv() !== null ||
    (typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers")
  );
}
