// CyntrolX Docs must not contact upstream or hosted-SaaS services. The list of
// connections the app may make is in docs/ENVIRONMENT.md ("Outbound
// connections"); this test fails when code, dependencies, the image or the
// build output reintroduce one that is not on it.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const SOURCE_DIRS = ["app", "components", "context", "cx", "lib", "pages", "styles", "locales"];
const SOURCE_FILES = ["middleware.ts", "instrumentation.ts", "next.config.mjs"];
const CODE = /\.(tsx?|jsx?|mjs|cjs|css|json)$/;

const GOOGLE_FONTS = /fonts\.googleapis|fonts\.gstatic/i;

// Vendor endpoints and SDKs that must never be called. Matched against
// string literals and code, not comments.
const VENDOR = [
  /papermark\.(io|com)/i,
  /vercel\.(app|sh)|vercel-insights|vercel-storage|edge-config\.vercel|api\.vercel\.com/i,
  /posthog/i,
  /tinybird\.co/i,
  /trigger\.dev/i,
  /hanko\.io/i,
  /jitsu\.com|@jitsu\//i,
  /\bdub\.(co|sh)\b/i,
  /upstash\.io|qstash/i,
  /\bcal\.com\b/i,
  /hooks\.slack\.com|slack\.com\/api/i,
  /sentry\.io|ingest\.sentry/i,
  /segment\.(io|com)|mixpanel|amplitude\.com|intercom\.io|crisp\.chat|hotjar|plausible\.io/i,
  /googletagmanager|google-analytics/i,
  GOOGLE_FONTS,
  /cdnjs\.cloudflare\.com|unpkg\.com|cdn\.jsdelivr\.net/i,
  /gravatar\.com/i,
  /faisalman\.github\.io/i,
  /officeapps\.live\.com/i,
  /resend\.com|api\.stripe\.com/i,
  /telemetry\.nextjs\.org|checkpoint\.prisma\.io/i,
];

// CyntrolX's own pages the sign-in screen links to (Back to site, Status, Trust center, Privacy, Terms in
// app/(auth)/login): links a visitor follows, never fetched by the app. Exactly these hosts, nothing broader.
const CYNTROLX_LINK_HOSTS = ["cyntrolx.com", "status.cyntrolx.com", "trust.cyntrolx.com"];
const LINK_HOSTS_RE = CYNTROLX_LINK_HOSTS.map((h) => h.replace(/\./g, "\\.")).join("|");
const CYNTROLX_LINK = new RegExp(`^(${LINK_HOSTS_RE})$`);
// Remote assets in the browser: src may name nothing remote; href may link only to CYNTROLX_LINK_HOSTS.
const REMOTE_SRC = /\bsrc\s*[=:]\s*\{?\s*[`"']https?:\/\/(?!www\.youtube-nocookie\.com\/embed\/|localhost)/;
const REMOTE_HREF = new RegExp(
  `\\bhref\\s*[=:]\\s*\\{?\\s*[\`"']https?:\\/\\/(?!www\\.youtube-nocookie\\.com\\/embed\\/|localhost|(?:${LINK_HOSTS_RE})[/\`"'])`,
);

// Hosts that may appear as literals in code, and why.
const ALLOWED_HOSTS: [RegExp, string][] = [
  [CYNTROLX_LINK, "links on the sign-in page to CyntrolX's own site, status page and trust center; never fetched"],
  [/^www\.w3\.org$/, "XML namespaces in SVG"],
  [/^(localhost|127\.0\.0\.1)$/, "local defaults"],
  [/(^|\.)example\.(com|org)$|\.invalid$/, "placeholders"],
  [/^github\.com$/, "the AGPL source link default (cx/brand.ts); a link, never fetched"],
  [/^(app|www)\.notion\.com$/, "Notion pages a team member shares as documents"],
  [/^www\.youtube(-nocookie)?\.com$/, "videos a team member embeds in a data room introduction"],
  [/^\$\{/, "built from configuration or user content at run time"],
  [/^s3\.\$\{[^}]+\}\.amazonaws\.com$/, "the operator's S3 bucket (cx/csp.ts)"],
  [/^platform\.cyntrolx\.com$/, "the CyntrolX logo in e-mails (EMAIL_FILES): loaded by the recipient's mail client, never by the app or a browser"],
];

// E-mail markup, rendered on the server and read in mail clients, never served to a browser. Their only remote
// resource is the CyntrolX logo every CyntrolX e-mail carries (docs/ENVIRONMENT.md, "Mail clients").
const EMAIL_FILES = [join("components", "emails", "shared", "layout.tsx")];
const EMAIL_LOGO_SRC = /^\s*src: "https:\/\/platform\.cyntrolx\.com\/media\/email\/cyntrolx-logo-light-v\d+-2x\.png",$/m;

const VENDOR_PACKAGES =
  /^(posthog-js|posthog-node|@posthog\/|@vercel\/|@upstash\/|@trigger\.dev\/|@jitsu\/|@teamhanko\/|dub$|@dub\/|@tinybirdco\/|@calcom\/|@sentry\/|@boxyhq\/|stripe$|@stripe\/|resend$|@slack\/|@segment\/|mixpanel|@amplitude\/|@datadog\/|newrelic$|@opentelemetry\/exporter)/;

function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (name === "node_modules") continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else out.push(path);
  }
  return out;
}

/** Remove // and /* *\/ comments, leaving strings intact (as scripts/check-brand.mjs). */
function stripComments(src: string): string {
  let out = "";
  let quote: string | null = null;
  for (let i = 0; i < src.length; i += 1) {
    const c = src[i];
    const n = src[i + 1];
    if (quote) {
      out += c;
      if (c === "\\") {
        out += n ?? "";
        i += 1;
      } else if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      quote = c;
      out += c;
    } else if (c === "/" && n === "/" && src[i - 1] !== ":") {
      while (i < src.length && src[i] !== "\n") i += 1;
      out += "\n";
    } else if (c === "/" && n === "*") {
      i += 2;
      while (i < src.length && !(src[i] === "*" && src[i + 1] === "/")) i += 1;
      i += 1;
    } else out += c;
  }
  return out;
}

const sources = [
  ...SOURCE_DIRS.flatMap((dir) => walk(join(ROOT, dir))),
  ...SOURCE_FILES.map((file) => join(ROOT, file)),
  ...walk(join(ROOT, "docker")),
  // Static files served to browsers, except third-party code kept verbatim.
  ...walk(join(ROOT, "public")).filter((p) => !p.includes(`${join("public", "vendor")}`)),
]
  .filter((path) => CODE.test(path) || /\.(svg|html|txt|sh|webmanifest)$/.test(path))
  .map((path) => {
    const text = readFileSync(path, "utf8");
    let code = text;
    if (path.endsWith(".sh")) code = text.replace(/^\s*#.*$/gm, "");
    else if (CODE.test(path) && !path.endsWith(".json")) code = stripComments(text);
    return { path: relative(ROOT, path), code };
  });

describe("no upstream or hosted-SaaS endpoints in the code", () => {
  it("scans the sources", () => {
    expect(sources.length).toBeGreaterThan(500);
  });

  it("names no vendor endpoint", () => {
    const hits = sources.flatMap(({ path, code }) =>
      VENDOR.filter((re) => re.test(code)).map((re) => `${path}: ${re}`),
    );
    expect(hits).toEqual([]);
  });

  it("uses only allowed absolute URLs", () => {
    const hits: string[] = [];
    for (const { path, code } of sources) {
      for (const [, host] of code.matchAll(/https?:\/\/([^/\s"'`)<>?#]+)/g)) {
        const bare = host.replace(/:.*$/, "");
        if (bare === ".*") continue; // input pattern "https://.*"
        if (!ALLOWED_HOSTS.some(([re]) => re.test(bare))) hits.push(`${path}: ${host}`);
      }
    }
    expect(hits).toEqual([]);
  });

  it("allows exactly CyntrolX's own sign-in links, nothing broader", () => {
    expect(["cyntrolx.com", "status.cyntrolx.com", "trust.cyntrolx.com"].every((h) => CYNTROLX_LINK.test(h))).toBe(true);
    expect(["www.cyntrolx.com", "evilcyntrolx.com", "cyntrolx.com.evil.example", "cyntrolx.io", "app.cyntrolx.com"].some((h) => CYNTROLX_LINK.test(h))).toBe(false);
    expect(REMOTE_HREF.test('href="https://status.cyntrolx.com"')).toBe(false);
    expect(REMOTE_HREF.test('href: "https://cyntrolx.com/privacy"')).toBe(false);
    expect(REMOTE_HREF.test('href="https://cyntrolx.com.evil.example/x.css"')).toBe(true);
    expect(REMOTE_HREF.test('href="https://evil.example/"')).toBe(true);
    expect(REMOTE_SRC.test('src="https://cyntrolx.com/x.js"')).toBe(true);
  });

  it("loads no remote scripts, images or styles in the browser", () => {
    const remoteAssets = sources.filter(({ path, code }) => {
      // The e-mail layout may name exactly the CyntrolX logo, and nothing else remote.
      const own = EMAIL_FILES.some((f) => path.endsWith(f)) ? code.replace(EMAIL_LOGO_SRC, "") : code;
      return REMOTE_SRC.test(own) || REMOTE_HREF.test(own);
    });
    expect(remoteAssets.map(({ path }) => path)).toEqual([]);
  });

  it("the e-mail layout loads exactly the CyntrolX logo", () => {
    const layout = sources.find(({ path }) => path.endsWith(EMAIL_FILES[0]!));
    expect(layout && EMAIL_LOGO_SRC.test(layout.code)).toBe(true);
    expect(REMOTE_SRC.test('src: "https://platform.cyntrolx.com/media/email/other.png",')).toBe(true);
  });
});

describe("no vendor SDKs in the dependency tree", () => {
  it("package.json lists none", () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
    const names = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
    expect(names.filter((n) => VENDOR_PACKAGES.test(n))).toEqual([]);
  });

  it("package-lock.json installs none", () => {
    const lock = JSON.parse(readFileSync(join(ROOT, "package-lock.json"), "utf8"));
    const installed = Object.keys(lock.packages)
      .filter(Boolean)
      .map((p) => p.slice(p.lastIndexOf("node_modules/") + "node_modules/".length));
    expect(installed.filter((n) => VENDOR_PACKAGES.test(n))).toEqual([]);
  });
});

describe("telemetry is off and cannot be switched back on", () => {
  it("next.config.mjs forces NEXT_TELEMETRY_DISABLED for next build/dev/lint", () => {
    const config = readFileSync(join(ROOT, "next.config.mjs"), "utf8");
    expect(config).toMatch(/^process\.env\.NEXT_TELEMETRY_DISABLED = "1";$/m);
  });

  it("the image sets both switches in every stage", () => {
    const dockerfile = readFileSync(join(ROOT, "Dockerfile"), "utf8");
    const base = dockerfile.slice(dockerfile.indexOf("AS base"), dockerfile.indexOf("AS deps"));
    expect(base).toMatch(/NEXT_TELEMETRY_DISABLED=1/);
    expect(base).toMatch(/CHECKPOINT_DISABLE=1/);
  });

  it("the entrypoint overrides whatever the task definition sets", () => {
    const entrypoint = readFileSync(join(ROOT, "docker/docker-entrypoint.sh"), "utf8");
    const exportLine = entrypoint.indexOf("export NEXT_TELEMETRY_DISABLED=1 CHECKPOINT_DISABLE=1");
    expect(exportLine).toBeGreaterThan(-1);
    expect(exportLine).toBeLessThan(entrypoint.indexOf('case "${1:-web}"'));
  });

  it("every Prisma CLI script runs without the update check", () => {
    const { scripts } = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
    for (const [name, command] of Object.entries<string>(scripts)) {
      if (/\bprisma\b/.test(command)) {
        expect(command, name).toMatch(/^CHECKPOINT_DISABLE=1 prisma /);
      }
    }
  });
});

describe("upstream service clients are inert", () => {
  const fetchSpy = vi.spyOn(globalThis, "fetch");
  afterEach(() => fetchSpy.mockClear());

  it("product analytics send nothing", async () => {
    const analytics = await import("@/lib/analytics");
    analytics.useAnalytics().capture("Link Viewed", { linkId: "lnk_1" });
    analytics.useAnalytics().identify("usr_1", { email: "ana.keller@northwind.example" });
    await analytics.identifyUser("usr_1");
    await analytics.trackAnalytics({ event: "Link Viewed" } as any);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("the marketing audience calls are no-ops", async () => {
    const mail = await import("@/lib/resend");
    await mail.subscribe("ana.keller@northwind.example");
    await mail.unsubscribe("ana.keller@northwind.example");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("advanced Excel mode (Microsoft Office Online) cannot be enabled", () => {
    const refusing = [
      "pages/api/teams/[teamId]/enable-advanced-mode.ts",
      "pages/api/teams/[teamId]/update-advanced-mode.ts",
      "pages/api/teams/[teamId]/settings.ts",
      "pages/api/teams/[teamId]/documents/[id]/advanced-mode.ts",
    ];
    for (const file of refusing) {
      expect(readFileSync(join(ROOT, file), "utf8"), file).toMatch(
        /if \((enableExcelAdvancedMode|enabled)\) \{\s*return res\s*\.status\(400\)/,
      );
    }
    const processDocument = readFileSync(join(ROOT, "lib/api/documents/process-document.ts"), "utf8");
    expect(processDocument).toMatch(/advancedExcelEnabled: false,/);
  });
});

// The browser bundles and the compiled server code, when a build exists.
const BUILT = join(ROOT, ".next");
describe.skipIf(!existsSync(join(BUILT, "BUILD_ID")))("build output", () => {
  const built = [
    ...walk(join(BUILT, "static")),
    ...walk(join(BUILT, "server")),
  ].filter((path) => /\.(js|html|css|json|rsc)$/.test(path));

  it("contains no vendor endpoint", () => {
    const hits: string[] = [];
    for (const path of built) {
      const text = readFileSync(path, "utf8");
      for (const re of VENDOR) {
        // Next.js's runtime keeps its font-optimisation provider list (Google
        // Fonts, Typekit); it only acts on <link> tags the app never renders,
        // which the source checks above guarantee.
        if (re === GOOGLE_FONTS) continue;
        if (re.test(text)) hits.push(`${relative(BUILT, path)}: ${re}`);
      }
    }
    expect(hits).toEqual([]);
  });
});
