import { insertEntitlement } from "@/lib/db/downloads";
import { getOptionalEnv } from "@/lib/utils/env";

export async function createEntitlement(input: {
  orderId: string;
  orderItemId: string;
  customerEmail: string;
  fileKey: string;
}) {
  const maxDownloads = Number(getOptionalEnv("DOWNLOAD_MAX_ATTEMPTS") ?? "5");

  return insertEntitlement({
    ...input,
    maxDownloads
  });
}
