import { NextApiRequest, NextApiResponse } from "next";

import NextAuth, { type NextAuthOptions } from "next-auth";

import { readOidcConfig } from "@/cx/auth/config";
import {
  type TenantClaim,
  type TenantDb,
  ensureTenantMembership,
  evaluateSignIn,
} from "@/cx/auth/tenant";
import { checkRateLimit, rateLimiters } from "@/cx/ratelimit";
import { OIDC_PROVIDER_ID, authOptions } from "@/lib/auth/auth-options";
import prisma from "@/lib/prisma";
import { getIpAddress } from "@/lib/utils/ip";

export { authOptions } from "@/lib/auth/auth-options";

// Modified for CyntrolX Docs (2026-11-14): OIDC-only sign-in with a tenant
// claim mapped to a team.

const getAuthOptions = (req: NextApiRequest): NextAuthOptions => {
  // The signIn callback runs before a new user exists in the database, so the
  // tenant is captured there and applied in the signIn event, where the user
  // id is the real one.
  let pending: { tenant: TenantClaim; admin: boolean } | null = null;

  return {
    ...authOptions,
    callbacks: {
      ...authOptions.callbacks,
      signIn: async ({ user, account, profile }) => {
        if (account?.provider !== OIDC_PROVIDER_ID) return false;

        const limit = await checkRateLimit(
          rateLimiters.auth,
          getIpAddress(req.headers),
        );
        if (!limit.success) return "/login?error=RateLimited";

        const decision = evaluateSignIn(
          profile as Record<string, unknown> | undefined,
          user.email,
          readOidcConfig(),
        );
        if (!decision.allow) {
          console.warn(
            JSON.stringify({ level: "warn", msg: "sign-in refused", reason: decision.reason }),
          );
          return `/login?error=${
            decision.reason === "no-tenant" ? "NoTenant" : "AccessDenied"
          }`;
        }
        pending = decision.tenant
          ? { tenant: decision.tenant, admin: decision.admin }
          : null;
        return true;
      },
    },
    events: {
      ...authOptions.events,
      signIn: async (message) => {
        if (!pending) return;
        await ensureTenantMembership(prisma as unknown as TenantDb, {
          userId: message.user.id,
          tenant: pending.tenant,
          admin: pending.admin,
        });
        if (message.user.email) {
          // An invitation to the same team is now redundant.
          const team = await prisma.team.findUnique({
            where: { oidcTenant: pending.tenant.id },
            select: { id: true },
          });
          if (team) {
            await prisma.invitation
              .deleteMany({ where: { email: message.user.email, teamId: team.id } })
              .catch(() => undefined);
          }
        }
      },
    },
  };
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  return NextAuth(req, res, getAuthOptions(req));
}
