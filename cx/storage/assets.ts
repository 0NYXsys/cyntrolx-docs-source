// CyntrolX Docs - small public assets (avatars, link-preview images).
//
// Assets are stored in the install's private bucket under "assets/" and served
// by the app at /api/file/asset/<name>, so the bucket never needs public
// access. Only raster image types are accepted; SVG is refused because it can
// carry script.
import { randomBytes } from "node:crypto";

import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

import { appUrl } from "../brand";
import { readStorageConfig, s3ClientOptions } from "./config";

export const ASSET_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/x-icon": "ico",
  "image/vnd.microsoft.icon": "ico",
};

export const ASSET_MAX_BYTES = 5 * 1024 * 1024;
const NAME = /^[a-f0-9]{32}\.(png|jpg|webp|gif|ico)$/;

export function isAssetName(name: string): boolean {
  return NAME.test(name);
}

export function assetContentType(name: string): string {
  const ext = name.split(".").pop();
  return (
    {
      png: "image/png",
      jpg: "image/jpeg",
      webp: "image/webp",
      gif: "image/gif",
      ico: "image/x-icon",
    } as Record<string, string>
  )[ext ?? ""] ?? "application/octet-stream";
}

/** Sniff the first bytes so a file cannot lie about being an image. */
export function sniffImage(buf: Uint8Array): string | null {
  const b = buf;
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  if (b.length >= 6 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return "image/gif";
  if (b.length >= 4 && b[0] === 0x00 && b[1] === 0x00 && b[2] === 0x01 && b[3] === 0x00) return "image/x-icon";
  return null;
}

let client: S3Client | undefined;
function s3() {
  client ??= new S3Client(s3ClientOptions(readStorageConfig()));
  return client;
}

/** Store an image and return its absolute public URL. */
export async function putPublicAsset(data: Uint8Array): Promise<string> {
  if (data.byteLength === 0 || data.byteLength > ASSET_MAX_BYTES) {
    throw new Error("Image must be between 1 byte and 5 MB");
  }
  const type = sniffImage(data);
  if (!type) throw new Error("Only PNG, JPEG, WebP, GIF and ICO images are accepted");
  const name = `${randomBytes(16).toString("hex")}.${ASSET_TYPES[type]}`;
  await s3().send(
    new PutObjectCommand({
      Bucket: readStorageConfig().bucket,
      Key: `assets/${name}`,
      Body: data,
      ContentType: type,
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );
  return `${appUrl()}/api/file/asset/${name}`;
}

export async function getPublicAsset(name: string) {
  if (!isAssetName(name)) return null;
  try {
    const out = await s3().send(
      new GetObjectCommand({
        Bucket: readStorageConfig().bucket,
        Key: `assets/${name}`,
      }),
    );
    if (!out.Body) return null;
    const bytes = await out.Body.transformToByteArray();
    return { bytes, contentType: assetContentType(name) };
  } catch {
    return null;
  }
}
