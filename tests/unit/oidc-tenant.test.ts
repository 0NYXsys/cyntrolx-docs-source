import { describe, expect, it } from "vitest";

import { readOidcConfig } from "@/cx/auth/config";
import {
  type TenantDb,
  ensureTenantMembership,
  evaluateSignIn,
  extractTenant,
  isAdminByClaim,
} from "@/cx/auth/tenant";

const env = {
  OIDC_ISSUER: "https://id.example.com/realms/acme/",
  OIDC_CLIENT_ID: "cyntrolx-docs",
  OIDC_CLIENT_SECRET: "s3cret",
  OIDC_ROLE_CLAIM: "roles",
  OIDC_ADMIN_VALUES: "docs-admin",
};

describe("OIDC configuration", () => {
  it("reads issuer and defaults", () => {
    const cfg = readOidcConfig(env);
    // The issuer is kept exactly as given; discovery drops the trailing slash.
    expect(cfg.issuer).toBe("https://id.example.com/realms/acme/");
    expect(cfg.wellKnown).toBe("https://id.example.com/realms/acme/.well-known/openid-configuration");
    expect(cfg.tenantClaim).toBe("tenant");
    expect(cfg.requireTenant).toBe(true);
    expect(cfg.scope).toBe("openid profile email");
  });

  it("refuses a plain-http issuer except on loopback", () => {
    expect(() => readOidcConfig({ ...env, OIDC_ISSUER: "http://id.example.com" })).toThrow(/https/);
    expect(readOidcConfig({ ...env, OIDC_ISSUER: "http://127.0.0.1:8080" }).issuer).toBe(
      "http://127.0.0.1:8080",
    );
  });
});

describe("tenant claim", () => {
  const cfg = readOidcConfig(env);

  it("extracts a tenant and its display name", () => {
    expect(extractTenant({ tenant: "northwind", tenant_name: "Northwind Security" }, cfg)).toEqual({
      id: "northwind",
      name: "Northwind Security",
    });
  });

  it("supports nested claims", () => {
    const nested = readOidcConfig({ ...env, OIDC_TENANT_CLAIM: "org.id" });
    expect(extractTenant({ org: { id: "contoso" } }, nested)?.id).toBe("contoso");
  });

  it("treats malformed tenant values as absent", () => {
    expect(extractTenant({ tenant: ["a", "b"] }, cfg)).toBeNull();
    expect(extractTenant({ tenant: "../admin" }, cfg)).toBeNull();
    expect(extractTenant({ tenant: "" }, cfg)).toBeNull();
  });

  it("decides admin by the configured role claim", () => {
    expect(isAdminByClaim({ roles: ["viewer", "docs-admin"] }, cfg)).toBe(true);
    expect(isAdminByClaim({ roles: "viewer" }, cfg)).toBe(false);
  });

  it("refuses sign-in without e-mail, with unverified e-mail, or without a tenant", () => {
    expect(evaluateSignIn({ tenant: "t" }, null, cfg)).toEqual({ allow: false, reason: "no-email" });
    expect(evaluateSignIn({ tenant: "t", email_verified: false }, "a@b.c", cfg)).toEqual({
      allow: false,
      reason: "email-unverified",
    });
    expect(evaluateSignIn({}, "a@b.c", cfg)).toEqual({ allow: false, reason: "no-tenant" });
    expect(evaluateSignIn({ tenant: "t" }, "a@b.c", cfg)).toMatchObject({ allow: true });
  });

  it("allows tenantless sign-in when the operator disables the requirement", () => {
    const relaxed = readOidcConfig({ ...env, OIDC_REQUIRE_TENANT: "false" });
    expect(evaluateSignIn({}, "a@b.c", relaxed)).toEqual({ allow: true, tenant: null, admin: false });
  });
});

/** In-memory stand-in for the two tables the mapping touches. */
function fakeDb() {
  const teams: { id: string; oidcTenant: string; name: string }[] = [];
  const members: { userId: string; teamId: string; role: string }[] = [];
  const tx = {
    team: {
      async upsert(args: any) {
        let t = teams.find((x) => x.oidcTenant === args.where.oidcTenant);
        if (!t) {
          t = { id: `team_${teams.length + 1}`, oidcTenant: args.create.oidcTenant, name: args.create.name };
          teams.push(t);
        }
        return { id: t.id };
      },
    },
    userTeam: {
      async findUnique(args: any) {
        const k = args.where.userId_teamId;
        const m = members.find((x) => x.userId === k.userId && x.teamId === k.teamId);
        return m ? { role: m.role } : null;
      },
      async count(args: any) {
        return members.filter((x) => x.teamId === args.where.teamId).length;
      },
      async create(args: any) {
        members.push({ ...args.data });
        return args.data;
      },
      async update(args: any) {
        const k = args.where.userId_teamId;
        const m = members.find((x) => x.userId === k.userId && x.teamId === k.teamId)!;
        m.role = args.data.role;
        return m;
      },
    },
  };
  const db: TenantDb = { $transaction: async (fn) => fn(tx as any) };
  return { db, teams, members };
}

describe("tenant to team mapping", () => {
  const northwind = { id: "northwind", name: "Northwind Security" };

  it("creates the team on first sign-in and makes the first member admin", async () => {
    const { db, teams, members } = fakeDb();
    const r = await ensureTenantMembership(db, { userId: "u1", tenant: northwind });
    expect(r).toMatchObject({ role: "ADMIN", createdMembership: true });
    expect(teams).toHaveLength(1);
    expect(members).toEqual([{ userId: "u1", teamId: r.teamId, role: "ADMIN" }]);
  });

  it("adds later members of the same tenant to the same team as members", async () => {
    const { db, teams } = fakeDb();
    const a = await ensureTenantMembership(db, { userId: "u1", tenant: northwind });
    const b = await ensureTenantMembership(db, { userId: "u2", tenant: northwind });
    expect(b.teamId).toBe(a.teamId);
    expect(b.role).toBe("MEMBER");
    expect(teams).toHaveLength(1);
  });

  it("keeps tenants apart", async () => {
    const { db } = fakeDb();
    const a = await ensureTenantMembership(db, { userId: "u1", tenant: northwind });
    const c = await ensureTenantMembership(db, { userId: "u3", tenant: { id: "contoso", name: "Contoso" } });
    expect(c.teamId).not.toBe(a.teamId);
  });

  it("is idempotent and promotes a member when the provider marks them admin", async () => {
    const { db, members } = fakeDb();
    await ensureTenantMembership(db, { userId: "u1", tenant: northwind });
    await ensureTenantMembership(db, { userId: "u2", tenant: northwind });
    const again = await ensureTenantMembership(db, { userId: "u2", tenant: northwind, admin: true });
    expect(again).toMatchObject({ role: "ADMIN", createdMembership: false });
    expect(members.filter((m) => m.userId === "u2")).toHaveLength(1);
  });
});
