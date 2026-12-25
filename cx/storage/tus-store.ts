// CyntrolX Docs - resumable-upload datastore backed by the configured bucket.
import { S3Store } from "@tus/s3-store";

import { readStorageConfig, s3ClientOptions } from "./config";

/**
 * tus datastore for the install's bucket. Construction is deferred until the
 * first request so `next build` does not need storage variables.
 */
export function createUploadStore(): S3Store {
  const config = readStorageConfig();
  return new S3Store({
    partSize: 8 * 1024 * 1024,
    s3ClientConfig: {
      bucket: config.bucket,
      ...s3ClientOptions(config),
    } as any,
  });
}

let cached: S3Store | undefined;

/** Proxy that builds the real store on first use. */
export const uploadStore: S3Store = new Proxy({} as S3Store, {
  get(_target, prop) {
    cached ??= createUploadStore();
    const value = (cached as any)[prop];
    return typeof value === "function" ? value.bind(cached) : value;
  },
  set(_target, prop, value) {
    cached ??= createUploadStore();
    (cached as any)[prop] = value;
    return true;
  },
  has(_target, prop) {
    cached ??= createUploadStore();
    return prop in (cached as any);
  },
});
