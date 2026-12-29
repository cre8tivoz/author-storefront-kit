import { getCloudflareEnv } from "../platform/runtime.ts";

function readEnv(name: string): string | undefined {
  const fromCloudflare = getCloudflareEnv()?.[name];
  if (typeof fromCloudflare === "string" && fromCloudflare.length > 0) {
    return fromCloudflare;
  }

  const fromImport =
    typeof import.meta !== "undefined" && import.meta.env ? import.meta.env[name] : undefined;
  if (typeof fromImport === "string" && fromImport.length > 0) {
    return fromImport;
  }

  if (typeof process !== "undefined") {
    const fromProcess = process.env[name];
    if (typeof fromProcess === "string" && fromProcess.length > 0) {
      return fromProcess;
    }
  }

  return undefined;
}

export function getRequiredEnv(name: string) {
  const value = readEnv(name);
  if (!value) {
    throw new Error(`${name} is not configured.`);
  }

  return value;
}

export function getOptionalEnv(name: string) {
  return readEnv(name);
}
