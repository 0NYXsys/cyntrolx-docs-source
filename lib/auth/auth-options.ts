// Modified for CyntrolX Docs (2026-11-14): sign-in is a single external OIDC
// provider. E-mail links, social logins, passkeys and SAML were removed.
import { PrismaAdapter } from "@next-auth/prisma-adapter";
import { type NextAuthOptions } from "next-auth";
import type { OAuthConfig } from "next-auth/providers/oauth";

import { oidcConfigured, readOidcConfig } from "@/cx/auth/config";
import prisma from "@/lib/prisma";
import { CustomUser } from "@/lib/types";

export const OIDC_PROVIDER_ID = "oidc";

type OidcProfile = Record<string, unknown> & {
  sub: string;
  email?: string;
  name?: string;
  preferred_username?: string;
  picture?: string;
};

function oidcProvider(): OAuthConfig<OidcProfile> {
  const config = readOidcConfig();
  return {
    id: OIDC_PROVIDER_ID,
    name: config.providerName,
    type: "oauth",
    wellKnown: config.wellKnown,
    issuer: config.issuer,
    clientId: config.clientId,
    clientSecret: config.clientSecret,
    authorization: { params: { scope: config.scope } },
    idToken: true,
    checks: ["pkce", "state", "nonce"],
    // The provider is the only sign-in method, so an existing user with the
    // same e-mail (for example one created by an invitation) is the same person.
    allowDangerousEmailAccountLinking: true,
    profile(profile) {
      return {
        id: profile.sub,
        name: profile.name ?? profile.preferred_username ?? null,
        email: profile.email ? String(profile.email).toLowerCase() : null,
        image: profile.picture ?? null,
      } as any;
    },
  };
}

const secureCookies = (process.env.NEXTAUTH_URL ?? "").startsWith("https://");

export const authOptions: NextAuthOptions = {
  pages: {
    signIn: "/login",
    error: "/login",
  },
  // Providers are resolved lazily so a build without OIDC variables succeeds;
  // at runtime a missing configuration fails loudly on the first request.
  providers: oidcConfigured() ? [oidcProvider()] : [],
  adapter: PrismaAdapter(prisma),
  session: { strategy: "jwt", maxAge: 60 * 60 * 12 },
  useSecureCookies: secureCookies,
  callbacks: {
    jwt: async (params) => {
      const { token, user, trigger } = params;
      if (!token.email) {
        return {};
      }
      if (user) {
        token.user = user;
      }
      if (trigger === "update") {
        const user = token?.user as CustomUser;
        const refreshedUser = await prisma.user.findUnique({
          where: { id: user.id },
        });
        if (refreshedUser) {
          token.user = refreshedUser;
        } else {
          return {};
        }
      }
      return token;
    },
    session: async ({ session, token }) => {
      (session.user as CustomUser) = {
        id: token.sub,
        // @ts-ignore
        ...(token || session).user,
      };
      return session;
    },
  },
};
