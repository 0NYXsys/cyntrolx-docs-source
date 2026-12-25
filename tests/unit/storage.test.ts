import { describe, expect, it } from "vitest";

import { assetContentType, isAssetName, sniffImage } from "@/cx/storage/assets";
import { readStorageConfig, s3ClientOptions } from "@/cx/storage/config";
import { allowedStorageOrigins, assertStorageUrl } from "@/cx/storage/url-guard";

describe("storage config", () => {
  it("requires a bucket", () => {
    expect(() => readStorageConfig({})).toThrow(/STORAGE_S3_BUCKET/);
  });

  it("uses the default credential chain when no keys are set (task role)", () => {
    const cfg = readStorageConfig({ STORAGE_S3_BUCKET: "docs-prod" });
    expect(cfg.region).toBe("eu-central-1");
    expect(cfg.forcePathStyle).toBe(false);
    expect(s3ClientOptions(cfg)).not.toHaveProperty("credentials");
  });

  it("supports S3-compatible endpoints with path-style and static keys", () => {
    const cfg = readStorageConfig({
      STORAGE_S3_BUCKET: "docs",
      STORAGE_S3_ENDPOINT: "http://minio:9000",
      STORAGE_S3_ACCESS_KEY_ID: "k",
      STORAGE_S3_SECRET_ACCESS_KEY: "s",
    });
    expect(cfg.forcePathStyle).toBe(true);
    expect(s3ClientOptions(cfg)).toMatchObject({
      endpoint: "http://minio:9000",
      forcePathStyle: true,
      credentials: { accessKeyId: "k", secretAccessKey: "s" },
    });
  });

  it("rejects half-configured static credentials", () => {
    expect(() =>
      readStorageConfig({ STORAGE_S3_BUCKET: "b", STORAGE_S3_ACCESS_KEY_ID: "k" }),
    ).toThrow(/both/);
  });
});

describe("storage URL guard (SSRF)", () => {
  const aws = { STORAGE_S3_BUCKET: "docs-prod", STORAGE_S3_REGION: "eu-central-1" };

  it("allows the bucket's virtual-hosted and path-style origins", () => {
    expect(allowedStorageOrigins(aws)).toEqual(
      expect.arrayContaining([
        "https://docs-prod.s3.eu-central-1.amazonaws.com",
        "https://s3.eu-central-1.amazonaws.com",
      ]),
    );
    expect(() =>
      assertStorageUrl("https://docs-prod.s3.eu-central-1.amazonaws.com/t/doc_1/a.pdf?X-Amz-Signature=x", aws),
    ).not.toThrow();
  });

  it("refuses other hosts, metadata endpoints and embedded credentials", () => {
    expect(() => assertStorageUrl("http://169.254.169.254/latest/meta-data/", aws)).toThrow();
    expect(() => assertStorageUrl("https://evil.example/a.pdf", aws)).toThrow();
    expect(() =>
      assertStorageUrl("https://user:pw@docs-prod.s3.eu-central-1.amazonaws.com/a", aws),
    ).toThrow();
  });

  it("allows plain http only for an operator-configured http endpoint", () => {
    const local = { STORAGE_S3_BUCKET: "b", STORAGE_S3_ENDPOINT: "http://127.0.0.1:9000" };
    expect(() => assertStorageUrl("http://127.0.0.1:9000/b/x.pdf", local)).not.toThrow();
    expect(() => assertStorageUrl("http://127.0.0.1:9001/b/x.pdf", local)).toThrow();
  });
});

describe("image assets", () => {
  it("sniffs real image signatures and rejects everything else", () => {
    expect(sniffImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(sniffImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffImage(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
  });

  it("only serves generated asset names", () => {
    expect(isAssetName("0123456789abcdef0123456789abcdef.png")).toBe(true);
    expect(isAssetName("../../etc/passwd")).toBe(false);
    expect(isAssetName("0123456789abcdef0123456789abcdef.svg")).toBe(false);
    expect(assetContentType("0123456789abcdef0123456789abcdef.jpg")).toBe("image/jpeg");
  });
});
