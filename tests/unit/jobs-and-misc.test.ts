import { describe, expect, it } from "vitest";

import { csvField, toCsv } from "@/cx/analytics/export";
import { geoFromHeaders } from "@/cx/analytics/geo";
import {
  asDataroomCardLayout,
  classifyDataroomBanner,
  publicLinkMeta,
  resolveBrandLogo,
} from "@/cx/branding";
import { verifyCronSecret } from "@/cx/cron";
import { parseDelay, runIdFor } from "@/cx/jobs";
import { formatLocation, isIgnoredViewer } from "@/cx/jobs/notify-view";
import { createProgressToken, verifyProgressToken } from "@/cx/jobs/progress";
import { readMailConfig } from "@/cx/mail";
import { enabledFeatures } from "@/cx/settings";
import { resolveDocumentAccess } from "@/lib/dataroom/apply-default-permissions";

describe("jobs", () => {
  it("parses delays", () => {
    expect(parseDelay(undefined)).toBe(0);
    expect(parseDelay("15m")).toBe(900_000);
    expect(parseDelay(250)).toBe(250);
    expect(() => parseDelay("soon")).toThrow();
  });
  it("derives stable run ids from idempotency keys", () => {
    expect(runIdFor("t", "k")).toBe(runIdFor("t", "k"));
    expect(runIdFor("t", "k")).not.toBe(runIdFor("t", "k2"));
    expect(runIdFor("t")).not.toBe(runIdFor("t"));
  });
  it("signs short-lived progress tokens bound to a tag", () => {
    process.env.NEXTAUTH_SECRET = "unit-test-secret";
    const now = Date.now();
    const token = createProgressToken("version:abc", now);
    expect(verifyProgressToken(token, now)).toBe("version:abc");
    expect(verifyProgressToken(token, now + 16 * 60 * 1000)).toBeNull();
    expect(verifyProgressToken(token.replace(/.$/, "x"), now)).toBeNull();
  });
});

describe("view notifications", () => {
  it("formats known location parts only", () => {
    expect(formatLocation({ continent: null, country: "DE", region: "BE", city: "Berlin" })).toBe("Berlin, BE, DE");
    expect(formatLocation({ continent: null, country: "Unknown", region: "Unknown", city: "Unknown" })).toBeNull();
  });
  it("skips ignored viewer domains", () => {
    expect(isIgnoredViewer("ana@northwind.example", ["@northwind.example"])).toBe(true);
    expect(isIgnoredViewer("lena@contoso.example", ["northwind.example"])).toBe(false);
  });
});

describe("analytics helpers", () => {
  it("reads geography only from trusted proxy headers", () => {
    const headers = { "cloudfront-viewer-country": "DE", "cloudfront-viewer-city": "Frankfurt%20am%20Main" };
    expect(geoFromHeaders(headers, {})).toEqual({});
    expect(geoFromHeaders(headers, { TRUST_PROXY_GEO_HEADERS: "true" })).toMatchObject({
      country: "DE",
      city: "Frankfurt am Main",
    });
  });
  it("escapes CSV and neutralises formulas", () => {
    expect(csvField('a,"b"')).toBe('"a,""b"""');
    expect(csvField("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(toCsv(["h"], [["x"]])).toBe("h\r\nx\r\n");
  });
});

describe("data room default access", () => {
  it("inherits folder access or uses the root default", () => {
    expect(resolveDocumentAccess({ strategy: "INHERIT_FROM_PARENT", rootItemAccess: "VIEW_ONLY", folderId: null })).toEqual({ canView: true, canDownload: false });
    expect(resolveDocumentAccess({ strategy: "INHERIT_FROM_PARENT", rootItemAccess: "HIDDEN", folderId: null })).toBeNull();
    expect(resolveDocumentAccess({ strategy: "INHERIT_FROM_PARENT", rootItemAccess: "VIEW_ONLY", folderId: "f", folderAccess: { canView: true, canDownload: true } })).toEqual({ canView: true, canDownload: true });
    expect(resolveDocumentAccess({ strategy: "INHERIT_FROM_PARENT", rootItemAccess: "VIEW_ONLY", folderId: "f" })).toBeNull();
    expect(resolveDocumentAccess({ strategy: "HIDDEN_BY_DEFAULT", rootItemAccess: "VIEW_AND_DOWNLOAD", folderId: null })).toBeNull();
  });
});

describe("settings, mail, cron, branding", () => {
  it("only enables supported optional features", () => {
    expect([...enabledFeatures({ FEATURE_FLAGS: "dataroomIndex,ai,workflows" })]).toEqual(["dataroomIndex"]);
    expect(enabledFeatures({}).has("inDocumentLinks")).toBe(true);
  });
  it("requires STARTTLS unless explicitly disabled", () => {
    expect(readMailConfig({ SMTP_HOST: "email-smtp.eu-central-1.amazonaws.com", SMTP_FROM: "docs@example.com" })).toMatchObject({
      port: 587,
      secure: false,
      requireTLS: true,
      from: "CyntrolX Docs <docs@example.com>",
    });
    expect(readMailConfig({})).toBeNull();
  });
  it("checks the cron bearer secret in constant time", () => {
    const env = { CRON_SECRET: "0123456789abcdef-cron" };
    expect(verifyCronSecret("Bearer 0123456789abcdef-cron", env)).toBe(true);
    expect(verifyCronSecret("Bearer nope", env)).toBe(false);
    expect(verifyCronSecret("Bearer short", { CRON_SECRET: "short" })).toBe(false);
  });
  it("uses product defaults for viewer presentation", () => {
    expect(resolveBrandLogo(null)).toEqual({ kind: "default" });
    expect(resolveBrandLogo({ logo: "javascript:alert(1)" })).toEqual({ kind: "default" });
    expect(asDataroomCardLayout("WEIRD")).toBe("LIST");
    expect(classifyDataroomBanner("https://www.youtube.com/watch?v=x").kind).toBe("image");
    expect(classifyDataroomBanner("no-banner").kind).toBe("none");
    expect(publicLinkMeta({ link: {}, itemName: "Q3 report.pdf" }).metaTitle).toBe("Q3 report.pdf");
  });
});
