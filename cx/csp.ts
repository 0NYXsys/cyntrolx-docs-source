// CyntrolX Docs - Content-Security-Policy, computed per request so the storage
// origin (presigned upload/download URLs) comes from the runtime environment
// rather than from build-time values. Pure and edge-safe.
type Env = Record<string, string | undefined>;

export function storageOrigins(env: Env = process.env): string[] {
  const origins = new Set<string>();
  const add = (value?: string) => {
    if (!value) return;
    try {
      origins.add(new URL(value.includes("://") ? value : `https://${value}`).origin);
    } catch {
      // ignore malformed values
    }
  };
  add(env.STORAGE_S3_PUBLIC_ENDPOINT || env.STORAGE_S3_ENDPOINT);
  add(env.STORAGE_CDN_HOST);
  const bucket = env.STORAGE_S3_BUCKET;
  const region = env.STORAGE_S3_REGION || "eu-central-1";
  if (bucket && !env.STORAGE_S3_ENDPOINT) {
    add(`https://${bucket}.s3.${region}.amazonaws.com`);
    add(`https://s3.${region}.amazonaws.com`);
  }
  return [...origins];
}

// CyntrolX Analytics (cx/analytics-tag.tsx): the collector origin, when configured. An https
// origin only; anything else leaves the policy as it was.
export function analyticsOrigin(env: Env = process.env): string {
  const value = (env.NEXT_PUBLIC_CX_ANALYTICS_ORIGIN ?? "").replace(/\/+$/, "");
  return /^https:\/\/[a-z0-9.-]+$/.test(value) ? value : "";
}

export function contentSecurityPolicy(
  { embed = false }: { embed?: boolean } = {},
  env: Env = process.env,
): string {
  const files = storageOrigins(env).join(" ");
  const dev = env.NODE_ENV === "development";
  const analytics = analyticsOrigin(env);
  return [
    "default-src 'self'",
    // Next.js inlines its runtime bootstrap; the PDF renderer needs eval in
    // its worker. No third-party script origins are allowed; the only other origin is
    // CyntrolX's own analytics collector, when configured.
    `script-src 'self' 'unsafe-inline' 'unsafe-eval' ${analytics}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${files}`,
    "font-src 'self' data:",
    `media-src 'self' blob: ${files}`,
    `connect-src 'self' ${files} ${analytics}${dev ? " ws: wss: http:" : ""}`,
    "worker-src 'self' blob:",
    // Link documents and Notion pages are embedded by the viewer.
    "frame-src 'self' https:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https:",
    embed ? "frame-ancestors *" : "frame-ancestors 'none'",
  ]
    .map((d) => d.replace(/\s+/g, " ").trim())
    .join("; ");
}
