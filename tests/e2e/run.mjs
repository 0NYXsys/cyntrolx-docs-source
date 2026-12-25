#!/usr/bin/env node
// CyntrolX Docs - end-to-end check of the core flow against a running stack:
// OIDC sign-in with tenant mapping -> PDF upload -> page rendering job ->
// protected link (e-mail gate with verification, password, expiry, allow and
// block lists, downloads, watermark) -> visitor views pages -> analytics in
// Postgres and in the dashboard API -> view notification e-mail -> a shared
// spreadsheet renders from this origin -> security headers per route.
//
// Start Postgres, Redis, an S3-compatible store, tests/e2e/smtp-sink.py,
// tests/e2e/mock-oidc.mjs and the app first (see tests/e2e/README.md), then:
//
//   E2E_BASE_URL=http://localhost:3210 E2E_MAIL_DIR=/tmp/mail \
//   POSTGRES_PRISMA_URL=postgresql://... node tests/e2e/run.mjs
//
// Optional: E2E_SHOTS_DIR to save screenshots, CHROME_PATH for a browser binary.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { PrismaClient } from "@prisma/client";
import { chromium } from "playwright";

const here = dirname(fileURLToPath(import.meta.url));
const BASE = (process.env.E2E_BASE_URL || "http://localhost:3210").replace(/\/$/, "");
const MAIL = process.env.E2E_MAIL_DIR;
const SHOTS = process.env.E2E_SHOTS_DIR;
const FIXTURE = join(here, "fixtures", "assessment-summary.pdf");
const SHEET_FIXTURE = join(here, "fixtures", "vulnerability-register.csv");
assert.ok(MAIL, "E2E_MAIL_DIR must point at the SMTP sink's output directory");
if (SHOTS && !existsSync(SHOTS)) mkdirSync(SHOTS, { recursive: true });

const prisma = new PrismaClient();

// Repeated local runs trip the sign-in rate limit (10 per 20 minutes per
// address). With E2E_REDIS_URL set, the limiter state is cleared first.
if (process.env.E2E_REDIS_URL) {
  const { default: IORedis } = await import("ioredis");
  const redis = new IORedis(process.env.E2E_REDIS_URL);
  const keys = await redis.keys("cxdocs:rl:*");
  if (keys.length) await redis.del(...keys);
  await redis.quit();
}
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const results = [];
const step = async (name, fn) => {
  const t = Date.now();
  try {
    await fn();
    results.push(["ok", name]);
    console.log(`ok   ${name} (${Date.now() - t} ms)`);
  } catch (error) {
    results.push(["FAIL", name]);
    console.error(`FAIL ${name}\n     ${error?.stack || error}`);
    throw error;
  }
};
const shot = async (page, name) => {
  if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};
const mails = () =>
  readdirSync(MAIL)
    .filter((f) => f.endsWith(".txt"))
    .sort()
    .map((f) => ({ file: f, head: readFileSync(join(MAIL, f), "utf8") }));
const waitFor = async (what, fn, timeoutMs = 60000, everyMs = 500) => {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > until) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, everyMs));
  }
};

async function signIn(sub) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.error(`     page error: ${e.message}`));
  // /login hands off to the provider by itself after its redirect screen.
  await page.goto(`${BASE}/login`);
  await page.getByRole("status").filter({ hasText: "Redirecting to CyntrolX" }).waitFor();
  await page.locator(`button[name="sub"][value="${sub}"]`).click();
  return { ctx, page };
}

let ana, teamId, documentId, versionId, linkId, viewId;
const startMailCount = mails().length;

try {
  await step("OIDC sign-in creates the tenant's team, first member is admin", async () => {
    ana = await signIn("u-ana");
    await ana.page.waitForURL(`${BASE}/dashboard`);
    const team = await prisma.team.findUnique({
      where: { oidcTenant: "northwind" },
      include: { users: { include: { user: true } } },
    });
    assert.ok(team, "team for tenant northwind exists");
    teamId = team.id;
    const admin = team.users.find((u) => u.user.email === "ana.keller@northwind.example");
    assert.equal(admin?.role, "ADMIN");
    await shot(ana.page, "dashboard");
  });

  await step("second member of the same tenant joins the same team as member", async () => {
    const omar = await signIn("u-omar");
    await omar.page.waitForURL(`${BASE}/dashboard`);
    await omar.ctx.close();
    const m = await prisma.userTeam.findFirst({
      where: { teamId, user: { email: "omar.haddad@northwind.example" } },
    });
    assert.equal(m?.role, "MEMBER");
  });

  await step("a user without a tenant claim is refused", async () => {
    const guest = await signIn("u-notenant");
    await guest.page.waitForURL(/\/login\?error=NoTenant/);
    await guest.ctx.close();
  });

  await step("upload a PDF; the worker renders its pages", async () => {
    const page = ana.page;
    await page.goto(`${BASE}/documents`);
    await page.waitForLoadState("networkidle");
    const since = new Date(Date.now() - 1000);
    await page.locator('input[type="file"]').first().setInputFiles(FIXTURE);
    const doc = await waitFor("document row", () =>
      prisma.document.findFirst({
        where: { teamId, name: "assessment-summary.pdf", createdAt: { gte: since } },
        orderBy: { createdAt: "desc" },
      }),
    );
    documentId = doc.id;
    await waitFor("4 rendered pages", async () => {
      const v = await prisma.documentVersion.findFirst({
        where: { documentId, isPrimary: true },
        include: { _count: { select: { pages: true } } },
      });
      if (v?.hasPages && v._count.pages === 4) {
        versionId = v.id;
        return true;
      }
      return false;
    });
  });

  await step("create a protected link in the link sheet", async () => {
    const page = ana.page;
    await page.goto(`${BASE}/documents/${documentId}`);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: /Create link/i }).first().click();
    const dlg = page.getByRole("dialog");
    await dlg.getByPlaceholder("Recipient's Organization").fill("Contoso board pack");
    const toggle = (t) =>
      dlg
        .locator("div.flex")
        .filter({ hasText: new RegExp(`^${t}`) })
        .getByRole("switch")
        .first()
        .click();
    for (const t of [
      "Allow & block list",
      "Password protection",
      "Expiration date",
      "Download permissions",
      "Dynamic watermarking",
    ]) {
      await toggle(t);
    }
    await dlg.locator("textarea").nth(0).fill("lena.berg@contoso.example\n@northwind.example");
    await dlg.locator("textarea").nth(1).fill("blocked.user@contoso.example");
    await dlg.locator("#password").fill("Q3-review!");
    const exp = dlg.locator('input[id$="-datetime"]');
    await exp.fill("in 7 days");
    await exp.press("Enter");
    await dlg.locator("#watermark-text").fill("Confidential {{email}} {{date}}");
    await shot(page, "link-settings");
    const [resp] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith("/api/links") && r.request().method() === "POST"),
      dlg.getByRole("button", { name: /^Save link$/ }).click(),
    ]);
    assert.equal(resp.status(), 200);
    const link = await resp.json();
    linkId = link.id;
    assert.equal(link.emailProtected, true);
    assert.equal(link.allowDownload, true);
    assert.equal(link.enableWatermark, true);
    assert.ok(link.password, "password stored (encrypted)");
    assert.ok(new Date(link.expiresAt) > new Date(), "expiry in the future");
    await page.waitForTimeout(800);
    await shot(page, "document");
  });

  const views = (body) =>
    fetch(`${BASE}/api/views`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        linkId,
        documentId,
        userId: null,
        documentVersionId: versionId,
        hasPages: true,
        ...body,
      }),
    });

  await step("link refuses wrong password, blocked and non-allowed visitors", async () => {
    assert.equal((await views({ email: "lena.berg@contoso.example", password: "nope" })).status, 403);
    assert.equal((await views({ email: "blocked.user@contoso.example", password: "Q3-review!" })).status, 403);
    assert.equal((await views({ email: "someone@other.example", password: "Q3-review!" })).status, 403);
  });

  await step("allowed visitor verifies e-mail, reads all pages, downloads a watermarked PDF", async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
    const page = await ctx.newPage();
    await page.goto(`${BASE}/view/${linkId}`);
    await page.waitForLoadState("networkidle");
    await shot(page, "viewer-access");
    const before = mails().length;
    await page.locator("#email").fill("lena.berg@contoso.example");
    await page.locator("#password").fill("Q3-review!");
    await page.getByRole("button", { name: /Continue/ }).click();
    const otpMail = await waitFor("verification e-mail", () =>
      mails()
        .slice(before)
        .find((x) => /is your verification code/.test(x.head)),
    );
    const code = otpMail.head.match(/Subject: (\d{6}) is your verification code/)[1];
    await page.locator("input").first().click();
    await page.keyboard.type(code);
    const [resp] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith("/api/views") && r.request().method() === "POST"),
      page.getByRole("button", { name: /Continue/ }).click(),
    ]);
    const body = await resp.json();
    assert.ok(body.viewId, "view recorded");
    assert.equal(body.pages?.length, 4);
    viewId = body.viewId;
    await page.waitForTimeout(2500);
    await shot(page, "viewer");
    for (let i = 0; i < 3; i++) {
      await page.waitForTimeout(2200);
      await page.keyboard.press("ArrowRight");
    }
    await page.waitForTimeout(2500);
    // The download is bound to the visitor's session fingerprint, so it is
    // checked through the browser: the API response and the saved file.
    const [dl, file] = await Promise.all([
      page.waitForResponse(
        (r) => r.url().endsWith("/api/links/download") && r.request().method() === "POST",
      ),
      page.waitForEvent("download"),
      page.locator("button:has(svg.lucide-download)").first().click(),
    ]);
    assert.equal(dl.status(), 200, "download succeeds");
    assert.match(dl.headers()["content-type"] || "", /application\/pdf/);
    const pdf = readFileSync(await file.path());
    assert.equal(pdf.subarray(0, 5).toString(), "%PDF-", "watermarked PDF returned");
    if (SHOTS) writeFileSync(join(SHOTS, "watermarked-download.pdf"), pdf);
    await page.goto("about:blank");
    await page.waitForTimeout(1500);
    await ctx.close();
  });

  await step("analytics are stored per view and per page in Postgres", async () => {
    const pages = await waitFor("page events", async () => {
      const rows = await prisma.pageViewEvent.groupBy({
        by: ["pageNumber"],
        where: { viewId },
        _sum: { duration: true },
      });
      return rows.length >= 4 ? rows : null;
    });
    for (const p of pages) assert.ok((p._sum.duration ?? 0) > 0, `page ${p.pageNumber} has time`);
    assert.ok(await prisma.linkViewEvent.findFirst({ where: { viewId } }), "visit recorded");
    const view = await prisma.view.findUnique({ where: { id: viewId } });
    assert.equal(view?.viewerEmail, "lena.berg@contoso.example");
    assert.equal(view?.verified, true);
    assert.ok(view?.downloadedAt, "download recorded on the view");
  });

  await step("dashboard API serves per-link and per-page analytics", async () => {
    const r = await ana.page.request.get(`${BASE}/api/teams/${teamId}/documents/${documentId}/stats`);
    assert.equal(r.status(), 200);
    const stats = await r.json();
    assert.ok(stats.totalViews >= 1, "views counted");
    assert.ok((stats.duration?.data ?? []).length >= 4, "time per page available");
    await ana.page.goto(`${BASE}/documents/${documentId}`);
    await ana.page.waitForTimeout(2500);
    await shot(ana.page, "analytics");
  });

  await step("the owner receives a view notification e-mail", async () => {
    await waitFor("view notification", () =>
      mails()
        .slice(startMailCount)
        .find(
          (m) =>
            /To: ana\.keller@northwind\.example/.test(m.head) &&
            /viewed the document: assessment-summary\.pdf/.test(m.head),
        ),
    );
  });

  await step("expired links stop serving", async () => {
    await prisma.link.update({
      where: { id: linkId },
      data: { expiresAt: new Date(Date.now() - 60000) },
    });
    const r = await views({ email: "lena.berg@contoso.example", password: "Q3-review!" });
    assert.ok(r.status >= 400, `expected refusal, got ${r.status}`);
  });

  let sheetLinkId;
  await step("a shared spreadsheet renders from this origin only", async () => {
    const page = ana.page;
    await page.goto(`${BASE}/documents`);
    await page.waitForLoadState("networkidle");
    const [created] = await Promise.all([
      page.waitForResponse(
        (r) => /\/api\/teams\/[^/]+\/documents$/.test(r.url()) && r.request().method() === "POST",
        { timeout: 60000 },
      ),
      page.locator('input[type="file"]').first().setInputFiles(SHEET_FIXTURE),
    ]);
    assert.equal(created.status(), 201);
    const sheetDoc = await created.json();
    await page.goto(`${BASE}/documents/${sheetDoc.id}`);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: /Create link/i }).first().click();
    const dlg = page.getByRole("dialog");
    await dlg.getByPlaceholder("Recipient's Organization").fill("Contoso audit");
    await dlg.getByText("No email", { exact: true }).click();
    const [saved] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith("/api/links") && r.request().method() === "POST"),
      dlg.getByRole("button", { name: /^Save link$/ }).click(),
    ]);
    assert.equal(saved.status(), 200);
    sheetLinkId = (await saved.json()).id;

    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const visitor = await ctx.newPage();
    const app = new URL(BASE).host;
    const offOrigin = [];
    const refused = [];
    visitor.on("request", (r) => {
      const u = new URL(r.url());
      if (/^https?:$/.test(u.protocol) && u.host !== app && !/^127\.0\.0\.1:|^localhost:/.test(u.host)) {
        offOrigin.push(r.url());
      }
    });
    visitor.on("console", (m) => {
      if (/Content Security Policy|Refused to/i.test(m.text())) refused.push(m.text());
    });
    const grid = visitor.waitForResponse((r) =>
      r.url().endsWith("/vendor/handsontable/handsontable.full.min.js"),
    );
    await visitor.goto(`${BASE}/view/${sheetLinkId}`);
    assert.equal((await grid).status(), 200);
    await visitor.locator(".handsontable").first().waitFor({ timeout: 30000 });
    await visitor.getByText("CVE-2026-19499").first().waitFor({ timeout: 30000 });
    await shot(visitor, "sheet-viewer");
    await ctx.close();
    assert.deepEqual(offOrigin, [], "requests to other hosts");
    assert.deepEqual(refused, [], "Content-Security-Policy violations");
  });

  await step("security headers per route type", async () => {
    const head = async (path) => {
      const r = await fetch(`${BASE}${path}`, { redirect: "manual" });
      await r.arrayBuffer();
      return r.headers;
    };
    for (const path of ["/login", `/view/${linkId}`, `/view/${sheetLinkId}/embed`, "/api/health"]) {
      const h = await head(path);
      assert.equal(h.get("referrer-policy"), "strict-origin-when-cross-origin", path);
      assert.equal(
        h.get("permissions-policy"),
        "camera=(), microphone=(), geolocation=(), payment=()",
        path,
      );
      assert.equal(h.get("cross-origin-opener-policy"), "same-origin-allow-popups", path);
      assert.equal(h.get("x-content-type-options"), "nosniff", path);
      assert.equal(h.get("strict-transport-security"), null, path);
    }
    assert.match((await head("/login")).get("content-security-policy"), /frame-ancestors 'none'/);
    assert.match((await head(`/view/${linkId}`)).get("content-security-policy"), /frame-ancestors 'none'/);
    assert.match(
      (await head(`/view/${sheetLinkId}/embed`)).get("content-security-policy"),
      /frame-ancestors \*/,
    );
  });
} finally {
  await browser.close();
  await prisma.$disconnect();
  const failed = results.filter((r) => r[0] === "FAIL").length;
  console.log(`\n${results.length - failed}/${results.length} steps passed`);
  if (failed) process.exitCode = 1;
}
