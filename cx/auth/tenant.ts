// CyntrolX Docs - map an OIDC tenant claim to a team.
//
// The identity provider asserts which tenant a user belongs to. On sign-in the
// matching team is created if it does not exist and the user is attached to it.
// The first member of a new team is its admin; later members join as members
// unless the provider's role claim marks them as admins.
import { SELF_HOSTED_PLAN } from "../plan";
import type { OidcConfig } from "./config";

export type TenantClaim = { id: string; name: string };
export type TenantRole = "ADMIN" | "MEMBER";

const TENANT_ID = /^[A-Za-z0-9][A-Za-z0-9._:@-]{0,127}$/;

type Claims = Record<string, unknown> | null | undefined;

/** Read a claim by name, allowing a dotted path for nested claims. */
export function readClaim(claims: Claims, name: string): unknown {
  if (!claims) return undefined;
  if (Object.prototype.hasOwnProperty.call(claims, name)) return claims[name];
  let current: unknown = claims;
  for (const part of name.split(".")) {
    if (
      current === null ||
      typeof current !== "object" ||
      !Object.prototype.hasOwnProperty.call(current, part)
    ) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

/**
 * The tenant asserted by the provider, or null when absent or malformed.
 * A malformed value is treated as absent rather than coerced, so a provider
 * cannot steer a user into a team by sending an array or an odd string.
 */
export function extractTenant(
  claims: Claims,
  config: Pick<OidcConfig, "tenantClaim" | "tenantNameClaim">,
): TenantClaim | null {
  const raw = readClaim(claims, config.tenantClaim);
  if (typeof raw !== "string") return null;
  const id = raw.trim();
  if (!TENANT_ID.test(id)) return null;

  const rawName = readClaim(claims, config.tenantNameClaim);
  const name =
    typeof rawName === "string" && rawName.trim()
      ? rawName.trim().slice(0, 80)
      : id;
  return { id, name };
}

export function isAdminByClaim(
  claims: Claims,
  config: Pick<OidcConfig, "roleClaim" | "adminValues">,
): boolean {
  if (!config.roleClaim || config.adminValues.length === 0) return false;
  const raw = readClaim(claims, config.roleClaim);
  const values =
    typeof raw === "string"
      ? raw.split(/[\s,]+/)
      : Array.isArray(raw)
        ? raw.filter((v): v is string => typeof v === "string")
        : [];
  return values.some((v) => config.adminValues.includes(v));
}

export type SignInDecision =
  | { allow: true; tenant: TenantClaim | null; admin: boolean }
  | { allow: false; reason: "no-email" | "email-unverified" | "no-tenant" };

/** Decide whether a set of ID-token claims may sign in. */
export function evaluateSignIn(
  claims: Claims,
  email: string | null | undefined,
  config: OidcConfig,
): SignInDecision {
  if (!email) return { allow: false, reason: "no-email" };
  // Only an explicit `false` is a refusal; many providers omit the claim.
  if (readClaim(claims, "email_verified") === false) {
    return { allow: false, reason: "email-unverified" };
  }
  const tenant = extractTenant(claims, config);
  if (!tenant && config.requireTenant) {
    return { allow: false, reason: "no-tenant" };
  }
  return { allow: true, tenant, admin: isAdminByClaim(claims, config) };
}

/** The slice of the database client this module needs. */
export interface TenantDb {
  $transaction<T>(fn: (tx: TenantTx) => Promise<T>): Promise<T>;
}
export interface TenantTx {
  team: {
    upsert(args: {
      where: { oidcTenant: string };
      update: Record<string, never>;
      create: { name: string; oidcTenant: string; plan: string };
      select: { id: true };
    }): Promise<{ id: string }>;
  };
  userTeam: {
    findUnique(args: {
      where: { userId_teamId: { userId: string; teamId: string } };
      select: { role: true };
    }): Promise<{ role: string } | null>;
    count(args: { where: { teamId: string } }): Promise<number>;
    create(args: {
      data: { userId: string; teamId: string; role: TenantRole };
    }): Promise<unknown>;
    update(args: {
      where: { userId_teamId: { userId: string; teamId: string } };
      data: { role: TenantRole };
    }): Promise<unknown>;
  };
}

export type MembershipResult = {
  teamId: string;
  role: string;
  createdMembership: boolean;
};

/**
 * Attach a user to the team for their tenant, creating the team on first use.
 * Safe to call on every sign-in.
 */
export async function ensureTenantMembership(
  db: TenantDb,
  input: { userId: string; tenant: TenantClaim; admin?: boolean },
): Promise<MembershipResult> {
  return db.$transaction(async (tx) => {
    const team = await tx.team.upsert({
      where: { oidcTenant: input.tenant.id },
      update: {},
      create: {
        name: input.tenant.name,
        oidcTenant: input.tenant.id,
        plan: SELF_HOSTED_PLAN,
      },
      select: { id: true },
    });

    const key = { userId_teamId: { userId: input.userId, teamId: team.id } };
    const existing = await tx.userTeam.findUnique({
      where: key,
      select: { role: true },
    });

    if (existing) {
      if (input.admin && existing.role === "MEMBER") {
        await tx.userTeam.update({ where: key, data: { role: "ADMIN" } });
        return { teamId: team.id, role: "ADMIN", createdMembership: false };
      }
      return { teamId: team.id, role: existing.role, createdMembership: false };
    }

    const members = await tx.userTeam.count({ where: { teamId: team.id } });
    const role: TenantRole = input.admin || members === 0 ? "ADMIN" : "MEMBER";
    await tx.userTeam.create({
      data: { userId: input.userId, teamId: team.id, role },
    });
    return { teamId: team.id, role, createdMembership: true };
  });
}
