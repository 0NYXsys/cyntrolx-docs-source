// Modified for CyntrolX Docs (2026-11-14): single-host, self-hosted build.
// Standalone output for the container image and no hosted-platform rewrites.
// The Content-Security-Policy is set per request in middleware.ts (cx/csp.ts)
// so the storage origin is read from the runtime environment.

// Next.js telemetry (next build, next dev, next lint) is off whatever the
// environment says: Next.js reads this variable after loading this file, and
// any non-empty value disables it. The production server sends none.
process.env.NEXT_TELEMETRY_DISABLED = "1";

// Sent on every response. HSTS is added by the load balancer, not here.
// Cross-Origin-Opener-Policy: same-origin-allow-popups keeps windows this app
// opens (preview links, downloads) working and cuts the opener link to pages
// of other origins. It does not apply inside frames, so the embedded viewer is
// unaffected; framing is governed by the CSP frame-ancestors in cx/csp.ts.
const securityHeaders = [
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  reactStrictMode: true,
  poweredByHeader: false,
  pageExtensions: ["js", "jsx", "ts", "tsx", "mdx"],
  transpilePackages: ["@libpdf/core"],
  images: {
    minimumCacheTTL: 2592000, // 30 days
    // Images come from this origin or from presigned storage URLs, which the
    // optimiser cannot cache meaningfully; serve them as they are.
    unoptimized: true,
  },
  skipTrailingSlashRedirect: true,
  async redirects() {
    return [
      { source: "/", destination: "/dashboard", permanent: false },
      { source: "/settings", destination: "/settings/general", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        source: "/view/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      },
      {
        // Embedded viewer: may be framed by other sites.
        source: "/view/:path*/embed",
        headers: [...securityHeaders, { key: "X-Robots-Tag", value: "noindex" }],
      },
      {
        source: "/login",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        source: "/unsubscribe",
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      },
    ];
  },
  // Next.js 15: these two left `experimental`; instrumentation.ts (which
  // starts the background job worker inside the server process) is loaded
  // without a flag, and missingSuspenseWithCSRBailout no longer exists.
  // The tracing root is this directory, not whatever directory above it
  // holds another lockfile (Next.js 15 guesses the workspace root).
  outputFileTracingRoot: import.meta.dirname,
  outputFileTracingIncludes: {
    "/api/mupdf/*": ["./node_modules/mupdf/dist/*.wasm"],
  },
  // Server-only Node libraries: load from node_modules at runtime.
  serverExternalPackages: ["bullmq", "ioredis", "nodemailer"],
  experimental: {
    optimizePackageImports: ["lucide-react", "@tremor/react", "date-fns", "lodash"],
  },
  webpack: (config) => {
    // Optional dependencies of @libpdf/core that this build does not use
    // (cloud KMS-based PDF encryption).
    config.resolve.alias = {
      ...config.resolve.alias,
      "@google-cloud/kms": false,
      "@google-cloud/secret-manager": false,
      // Node-only optional dependency of pdf.js; the viewer runs in the browser.
      canvas: false,
    };
    return config;
  },
};

export default nextConfig;
