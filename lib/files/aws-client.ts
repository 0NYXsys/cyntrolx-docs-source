import { S3Client } from "@aws-sdk/client-s3";

import {
  type StorageConfig,
  getStorageConfig,
  getTeamStorageConfigById,
  s3ClientOptions,
} from "@/cx/storage/config";

// Modified for CyntrolX Docs (2026-11-14): S3-compatible storage only, driven
// by STORAGE_S3_* variables; static credentials are optional.

export const getS3Client = (storageRegion?: string) => {
  return new S3Client(s3ClientOptions(getStorageConfig(storageRegion)));
};

export const getS3ClientForTeam = async (teamId: string) => {
  return new S3Client(s3ClientOptions(await getTeamStorageConfigById(teamId)));
};

/**
 * Gets both S3 client and storage config for a team in a single call.
 */
export const getTeamS3ClientAndConfig = async (
  teamId: string,
): Promise<{ client: S3Client; config: StorageConfig }> => {
  const config = await getTeamStorageConfigById(teamId);
  return { client: new S3Client(s3ClientOptions(config)), config };
};
