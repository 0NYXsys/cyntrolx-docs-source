// CyntrolX Docs - S3-compatible storage configuration.
// One bucket per install, described entirely by environment variables. Works
// with AWS S3, MinIO, Cloudflare R2, Ceph RGW and other S3-compatible stores.
// Static keys are optional: when absent the AWS default credential chain is
// used (for example an ECS task role).
import type { S3ClientConfig } from "@aws-sdk/client-s3";

export type StorageConfig = {
  bucket: string;
  /** Bucket for spreadsheet "advanced mode" copies. Defaults to `bucket`. */
  advancedBucket: string;
  region: string;
  endpoint?: string;
  forcePathStyle: boolean;
  accessKeyId?: string;
  secretAccessKey?: string;
  /** Optional CDN in front of the bucket (CloudFront signed URLs). */
  distributionHost?: string;
  distributionKeyId?: string;
  distributionKeyContents?: string;
};

type Env = Record<string, string | undefined>;

const clean = (v: string | undefined) => {
  const t = v?.trim();
  return t ? t : undefined;
};

export function readStorageConfig(env: Env = process.env): StorageConfig {
  const bucket = clean(env.STORAGE_S3_BUCKET);
  if (!bucket) {
    throw new Error("STORAGE_S3_BUCKET is not set");
  }
  const endpoint = clean(env.STORAGE_S3_ENDPOINT);
  const accessKeyId = clean(env.STORAGE_S3_ACCESS_KEY_ID);
  const secretAccessKey = clean(env.STORAGE_S3_SECRET_ACCESS_KEY);
  if (Boolean(accessKeyId) !== Boolean(secretAccessKey)) {
    throw new Error(
      "Set both STORAGE_S3_ACCESS_KEY_ID and STORAGE_S3_SECRET_ACCESS_KEY, or neither",
    );
  }
  const pathStyle = clean(env.STORAGE_S3_FORCE_PATH_STYLE);

  return {
    bucket,
    advancedBucket: clean(env.STORAGE_S3_ADVANCED_BUCKET) ?? bucket,
    region: clean(env.STORAGE_S3_REGION) ?? "eu-central-1",
    endpoint,
    // Custom endpoints (MinIO and friends) almost always need path-style.
    forcePathStyle:
      pathStyle !== undefined ? pathStyle === "true" : Boolean(endpoint),
    accessKeyId,
    secretAccessKey,
    distributionHost: clean(env.STORAGE_CDN_HOST),
    distributionKeyId: clean(env.STORAGE_CDN_KEY_ID),
    distributionKeyContents: clean(env.STORAGE_CDN_PRIVATE_KEY),
  };
}

/** Region argument is accepted for interface compatibility and ignored. */
export function getStorageConfig(_storageRegion?: string): StorageConfig {
  return readStorageConfig();
}

/** Every team shares the install's bucket; objects are keyed by team id. */
export async function getTeamStorageConfigById(
  _teamId: string,
): Promise<StorageConfig> {
  return readStorageConfig();
}

export function s3ClientOptions(config: StorageConfig): S3ClientConfig {
  return {
    region: config.region,
    endpoint: config.endpoint,
    forcePathStyle: config.forcePathStyle,
    ...(config.accessKeyId && config.secretAccessKey
      ? {
          credentials: {
            accessKeyId: config.accessKeyId,
            secretAccessKey: config.secretAccessKey,
          },
        }
      : {}),
  };
}
