import { Buffer } from "node:buffer";
import { getR2Bucket } from "@/lib/platform/runtime";
import { getOptionalEnv, getRequiredEnv } from "@/lib/utils/env";

function inferContentType(fileKey: string): string {
  const lower = fileKey.toLowerCase();
  if (lower.endsWith(".pdf")) {
    return "application/pdf";
  }
  if (lower.endsWith(".epub")) {
    return "application/epub+zip";
  }
  return "application/octet-stream";
}

export function getBlobAccess(): "private" | "public" {
  return getOptionalEnv("BLOB_ACCESS") === "public" ? "public" : "private";
}

export async function uploadEbookObject(input: {
  fileKey: string;
  bytes: Uint8Array;
  contentType: string;
}): Promise<void> {
  const bucket = await getR2Bucket();
  if (bucket) {
    await bucket.put(input.fileKey, input.bytes, {
      httpMetadata: {
        contentType: input.contentType
      }
    });
    return;
  }

  const { put } = await import("@vercel/blob");
  await put(input.fileKey, Buffer.from(input.bytes), {
    access: getBlobAccess(),
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: input.contentType,
    token: getRequiredEnv("BLOB_READ_WRITE_TOKEN")
  });
}

export async function openEbookStream(
  fileKey: string
): Promise<{ body: ReadableStream<Uint8Array>; contentType: string } | null> {
  const bucket = await getR2Bucket();
  if (bucket) {
    const obj = await bucket.get(fileKey);
    if (!obj) {
      return null;
    }

    return {
      body: obj.body,
      contentType: obj.httpMetadata?.contentType ?? inferContentType(fileKey)
    };
  }

  const { get } = await import("@vercel/blob");
  const result = await get(fileKey, {
    access: getBlobAccess(),
    token: getRequiredEnv("BLOB_READ_WRITE_TOKEN")
  });

  if (!result || result.statusCode !== 200 || !result.stream) {
    return null;
  }

  return {
    body: result.stream,
    contentType: result.blob.contentType ?? inferContentType(fileKey)
  };
}
