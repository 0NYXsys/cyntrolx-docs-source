// CyntrolX Docs - a minimal OpenID Connect provider for local end-to-end
// tests. NOT for production use. It implements discovery, authorization code
// flow with PKCE, a signed ID token, userinfo, JWKS and end-session, and shows
// a page listing test users so a browser (or Playwright) picks who signs in.
//
//   node tests/e2e/mock-oidc.mjs   (env: MOCK_OIDC_PORT, MOCK_OIDC_CLIENT_ID,
//                                         MOCK_OIDC_CLIENT_SECRET)
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";

import { SignJWT, exportJWK, generateKeyPair } from "jose";

const PORT = Number(process.env.MOCK_OIDC_PORT || 59100);
const ISSUER = `http://127.0.0.1:${PORT}`;
const CLIENT_ID = process.env.MOCK_OIDC_CLIENT_ID || "cyntrolx-docs-local";
const CLIENT_SECRET = process.env.MOCK_OIDC_CLIENT_SECRET || "local-test-secret";

/** Test identities. Tenants map to teams in the app. */
export const USERS = [
  {
    sub: "u-ana",
    email: "ana.keller@northwind.example",
    name: "Ana Keller",
    tenant: "northwind",
    tenant_name: "Northwind Security",
    roles: ["docs-admin"],
  },
  {
    sub: "u-omar",
    email: "omar.haddad@northwind.example",
    name: "Omar Haddad",
    tenant: "northwind",
    tenant_name: "Northwind Security",
    roles: [],
  },
  {
    sub: "u-lena",
    email: "lena.berg@contoso.example",
    name: "Lena Berg",
    tenant: "contoso",
    tenant_name: "Contoso Labs",
    roles: [],
  },
  {
    sub: "u-notenant",
    email: "guest@example.org",
    name: "No Tenant",
    roles: [],
  },
];

const { publicKey, privateKey } = await generateKeyPair("RS256");
const jwk = { ...(await exportJWK(publicKey)), kid: "mock-1", alg: "RS256", use: "sig" };

const codes = new Map(); // code -> { user, nonce, challenge, redirectUri }
const tokens = new Map(); // access token -> user

function send(res, status, body, headers = {}) {
  const isJson = typeof body !== "string";
  res.writeHead(status, {
    "Content-Type": isJson ? "application/json" : "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    ...headers,
  });
  res.end(isJson ? JSON.stringify(body) : body);
}

async function readForm(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return new URLSearchParams(Buffer.concat(chunks).toString("utf8"));
}

function clientAuth(req, form) {
  const header = req.headers.authorization || "";
  if (header.startsWith("Basic ")) {
    const [id, secret] = Buffer.from(header.slice(6), "base64")
      .toString("utf8")
      .split(":")
      .map(decodeURIComponent);
    return id === CLIENT_ID && secret === CLIENT_SECRET;
  }
  return form.get("client_id") === CLIENT_ID && form.get("client_secret") === CLIENT_SECRET;
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const server = createServer(async (req, res) => {
  const url = new URL(req.url, ISSUER);
  try {
    if (url.pathname === "/.well-known/openid-configuration") {
      return send(res, 200, {
        issuer: ISSUER,
        authorization_endpoint: `${ISSUER}/authorize`,
        token_endpoint: `${ISSUER}/token`,
        userinfo_endpoint: `${ISSUER}/userinfo`,
        jwks_uri: `${ISSUER}/jwks`,
        end_session_endpoint: `${ISSUER}/logout`,
        response_types_supported: ["code"],
        subject_types_supported: ["public"],
        id_token_signing_alg_values_supported: ["RS256"],
        scopes_supported: ["openid", "profile", "email"],
        token_endpoint_auth_methods_supported: ["client_secret_basic", "client_secret_post"],
        code_challenge_methods_supported: ["S256"],
        claims_supported: ["sub", "email", "email_verified", "name", "tenant", "tenant_name", "roles"],
      });
    }
    if (url.pathname === "/jwks") return send(res, 200, { keys: [jwk] });

    if (url.pathname === "/authorize" && req.method === "GET") {
      const p = url.searchParams;
      if (p.get("client_id") !== CLIENT_ID) return send(res, 400, "unknown client");
      const hidden = ["redirect_uri", "state", "nonce", "code_challenge", "code_challenge_method"]
        .map((k) => `<input type="hidden" name="${k}" value="${esc(p.get(k) ?? "")}">`)
        .join("");
      const buttons = USERS.map(
        (u) =>
          `<button name="sub" value="${esc(u.sub)}" data-email="${esc(u.email)}">${esc(u.name)} &lt;${esc(u.email)}&gt; ${u.tenant ? `· tenant ${esc(u.tenant)}` : "· no tenant"}</button>`,
      ).join("<br>");
      return send(
        res,
        200,
        `<!doctype html><title>Mock identity provider</title><body style="font-family:sans-serif;padding:24px"><h1>Mock identity provider</h1><p>Local test provider. Choose a user.</p><form method="post" action="/authorize">${hidden}${buttons}</form></body>`,
      );
    }

    if (url.pathname === "/authorize" && req.method === "POST") {
      const form = await readForm(req);
      const user = USERS.find((u) => u.sub === form.get("sub"));
      if (!user) return send(res, 400, "unknown user");
      const code = randomBytes(18).toString("base64url");
      codes.set(code, {
        user,
        nonce: form.get("nonce"),
        challenge: form.get("code_challenge"),
        redirectUri: form.get("redirect_uri"),
      });
      const target = new URL(form.get("redirect_uri"));
      target.searchParams.set("code", code);
      if (form.get("state")) target.searchParams.set("state", form.get("state"));
      res.writeHead(302, { Location: target.toString() });
      return res.end();
    }

    if (url.pathname === "/token" && req.method === "POST") {
      const form = await readForm(req);
      if (!clientAuth(req, form)) return send(res, 401, { error: "invalid_client" });
      const entry = codes.get(form.get("code"));
      codes.delete(form.get("code"));
      if (!entry || entry.redirectUri !== form.get("redirect_uri")) {
        return send(res, 400, { error: "invalid_grant" });
      }
      if (entry.challenge) {
        const verifier = form.get("code_verifier") || "";
        const computed = createHash("sha256").update(verifier).digest("base64url");
        if (computed !== entry.challenge) return send(res, 400, { error: "invalid_grant" });
      }
      const { user } = entry;
      const now = Math.floor(Date.now() / 1000);
      const claims = {
        email: user.email,
        email_verified: true,
        name: user.name,
        ...(user.tenant ? { tenant: user.tenant, tenant_name: user.tenant_name } : {}),
        roles: user.roles,
        ...(entry.nonce ? { nonce: entry.nonce } : {}),
      };
      const idToken = await new SignJWT(claims)
        .setProtectedHeader({ alg: "RS256", kid: jwk.kid })
        .setIssuer(ISSUER)
        .setAudience(CLIENT_ID)
        .setSubject(user.sub)
        .setIssuedAt(now)
        .setExpirationTime(now + 600)
        .sign(privateKey);
      const accessToken = randomBytes(24).toString("base64url");
      tokens.set(accessToken, user);
      return send(res, 200, {
        access_token: accessToken,
        token_type: "Bearer",
        expires_in: 600,
        id_token: idToken,
        scope: "openid profile email",
      });
    }

    if (url.pathname === "/userinfo") {
      const token = (req.headers.authorization || "").replace(/^Bearer /, "");
      const user = tokens.get(token);
      if (!user) return send(res, 401, { error: "invalid_token" });
      return send(res, 200, {
        sub: user.sub,
        email: user.email,
        email_verified: true,
        name: user.name,
        ...(user.tenant ? { tenant: user.tenant, tenant_name: user.tenant_name } : {}),
        roles: user.roles,
      });
    }

    if (url.pathname === "/logout") {
      const back = url.searchParams.get("post_logout_redirect_uri");
      if (back) {
        res.writeHead(302, { Location: back });
        return res.end();
      }
      return send(res, 200, "<p>Signed out of the mock provider.</p>");
    }

    return send(res, 404, { error: "not_found" });
  } catch (error) {
    return send(res, 500, { error: String(error) });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`mock OIDC provider on ${ISSUER} (client ${CLIENT_ID})`);
});
