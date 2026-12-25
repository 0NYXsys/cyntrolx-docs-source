// CyntrolX Docs - operator settings read from the environment.
//
// Upstream kept these lists in a hosted key-value service. Here every value is
// an environment variable so an install is configured in one place (the task
// definition or .env) and nothing is fetched at request time.

type Env = Record<string, string | undefined>;

/** Comma- or newline-separated list, trimmed, blanks dropped. */
export function listFromEnv(name: string, env: Env = process.env): string[] {
  return (env[name] ?? "")
    .split(/[,\n]/)
    .map((v) => v.trim())
    .filter(Boolean);
}

/**
 * Optional features that work in this build. Features that depended on the
 * upstream commercial code are not listed and cannot be switched on.
 */
export const SUPPORTED_FEATURES = [
  "inDocumentLinks",
  "roomChangeNotifications",
  "dataroomIndex",
  "annotations",
  "textSelection",
] as const;
export type SupportedFeature = (typeof SUPPORTED_FEATURES)[number];

export const DEFAULT_FEATURES: SupportedFeature[] = [
  "inDocumentLinks",
  "roomChangeNotifications",
];

/** Features enabled for every team. FEATURE_FLAGS replaces the defaults. */
export function enabledFeatures(env: Env = process.env): Set<SupportedFeature> {
  const raw = env.FEATURE_FLAGS;
  const wanted = raw === undefined ? DEFAULT_FEATURES : listFromEnv("FEATURE_FLAGS", env);
  return new Set(
    wanted.filter((f): f is SupportedFeature =>
      (SUPPORTED_FEATURES as readonly string[]).includes(f),
    ),
  );
}

/** Sign-in and viewer e-mail addresses refused outright (regex fragments). */
export function blockedEmailPatterns(env: Env = process.env): RegExp | null {
  const parts = listFromEnv("BLOCKED_EMAIL_PATTERNS", env);
  if (parts.length === 0) return null;
  try {
    return new RegExp(parts.join("|"), "i");
  } catch {
    console.error("[settings] BLOCKED_EMAIL_PATTERNS is not a valid pattern list");
    return null;
  }
}

/** Teams whose uploads skip the embedded-link keyword screen. */
export function trustedTeamIds(env: Env = process.env): Set<string> {
  return new Set(listFromEnv("TRUSTED_TEAM_IDS", env));
}

/** Hostnames whose pages may be embedded as a document (".x.com" = suffix). */
export function embeddableDomains(env: Env = process.env): string[] {
  return listFromEnv("EMBEDDABLE_DOMAINS", env).map((d) => d.toLowerCase());
}

/** Keywords that block a document whose embedded links contain them. */
export function blockedLinkKeywords(env: Env = process.env): string[] {
  return listFromEnv("BLOCKED_LINK_KEYWORDS", env).map((k) => k.toLowerCase());
}

export function hostMatches(hostname: string, entry: string): boolean {
  const host = hostname.toLowerCase();
  const rule = entry.toLowerCase();
  return rule.startsWith(".") ? host.endsWith(rule) : host === rule;
}

/**
 * Upstream's "advanced Excel mode" showed spreadsheets in Microsoft Office
 * Online: the browser framed Microsoft's viewer and Microsoft's servers
 * fetched the workbook through a signed storage URL. This build has no such
 * viewer; the endpoints that used to switch it on refuse to.
 */
export const ADVANCED_EXCEL_MODE_UNAVAILABLE =
  "Advanced Excel mode (Microsoft Office Online viewer) is not available.";
