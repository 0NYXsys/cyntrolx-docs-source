// Modified for CyntrolX Docs (2026-11-14): all files live in the install's
// S3-compatible bucket (STORAGE_S3_*); there is no other transport.
export const isS3Transport = () => true;

export const assertS3Transport = () => {};
