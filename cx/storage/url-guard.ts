// CyntrolX Docs - only fetch file URLs that point at the install's storage.
// Server-side code that downloads a presigned URL (PDF rendering, watermarks)
// uses this to refuse anything else (SSRF protection). Plain http is allowed
// only when the operator configured an http storage endpoint (local MinIO).
import { readStorageConfig } from "./config";

type Env = Record<string, string | undefined>;

export function allowedStorageOrigins(env: Env = process.env): string[] {
  const origins = new Set<string>();
  const add = (value?: string) => {
    if (!value) return;
    try {
      origins.add(new URL(value.includes("://") ? value : `https://${value}`).origin);
    } catch {
      // ignore malformed values
    }
  };
  let bucket: string | undefined;
  let region = "eu-central-1";
  try {
    const cfg = readStorageConfig(env);
    bucket = cfg.bucket;
    region = cfg.region;
    add(cfg.endpoint);
    add(cfg.distributionHost);
  } catch {
    // storage not configured: nothing is allowed
  }
  add(env.STORAGE_S3_PUBLIC_ENDPOINT);
  if (bucket && !env.STORAGE_S3_ENDPOINT) {
    add(`https://${bucket}.s3.${region}.amazonaws.com`);
    add(`https://s3.${region}.amazonaws.com`);
    add(`https://${bucket}.s3.amazonaws.com`);
  }
  return [...origins];
}

export function assertStorageUrl(url: string, env: Env = process.env): URL {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("Invalid URL format");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Unsupported URL protocol");
  }
  if (parsed.username || parsed.password) throw new Error("Credentials in URL are not allowed");
  if (!allowedStorageOrigins(env).includes(parsed.origin)) {
    throw new Error("Host not allowed: only the configured storage may be fetched");
  }
  return parsed;
}
