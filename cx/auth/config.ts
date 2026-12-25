// CyntrolX Docs - OIDC sign-in configuration, read from the environment.

export type OidcConfig = {
  /** Exactly as the provider states it (a trailing slash is significant). */
  issuer: string;
  /** Discovery document URL derived from the issuer. */
  wellKnown: string;
  clientId: string;
  clientSecret: string;
  scope: string;
  /** Display name on the sign-in button. */
  providerName: string;
  /** Claim holding the tenant identifier. */
  tenantClaim: string;
  /** Optional claim holding a human-readable tenant name. */
  tenantNameClaim: string;
  /** Refuse sign-in when the tenant claim is absent. */
  requireTenant: boolean;
  /** Optional claim listing roles or groups, and the values that grant admin. */
  roleClaim?: string;
  adminValues: string[];
};

type Env = Record<string, string | undefined>;

export function readOidcConfig(env: Env = process.env): OidcConfig {
  const issuer = env.OIDC_ISSUER?.trim();
  const clientId = env.OIDC_CLIENT_ID?.trim();
  const clientSecret = env.OIDC_CLIENT_SECRET;
  if (!issuer || !clientId || !clientSecret) {
    throw new Error(
      "OIDC is not configured: set OIDC_ISSUER, OIDC_CLIENT_ID and OIDC_CLIENT_SECRET",
    );
  }
  let parsed: URL;
  try {
    parsed = new URL(issuer);
  } catch {
    throw new Error("OIDC_ISSUER must be an absolute URL");
  }
  const local = ["localhost", "127.0.0.1"].includes(parsed.hostname);
  if (parsed.protocol !== "https:" && !local) {
    throw new Error("OIDC_ISSUER must use https");
  }
  return {
    issuer,
    wellKnown: `${issuer.replace(/\/$/, "")}/.well-known/openid-configuration`,
    clientId,
    clientSecret,
    scope: env.OIDC_SCOPE?.trim() || "openid profile email",
    providerName: env.OIDC_PROVIDER_NAME?.trim() || "single sign-on",
    tenantClaim: env.OIDC_TENANT_CLAIM?.trim() || "tenant",
    tenantNameClaim: env.OIDC_TENANT_NAME_CLAIM?.trim() || "tenant_name",
    requireTenant: env.OIDC_REQUIRE_TENANT !== "false",
    roleClaim: env.OIDC_ROLE_CLAIM?.trim() || undefined,
    adminValues: (env.OIDC_ADMIN_VALUES ?? "")
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean),
  };
}

export function oidcConfigured(env: Env = process.env): boolean {
  return Boolean(env.OIDC_ISSUER && env.OIDC_CLIENT_ID && env.OIDC_CLIENT_SECRET);
}
