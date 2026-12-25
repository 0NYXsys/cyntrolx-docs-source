// Integration tests for the Postgres analytics that replace Tinybird. They
// need a migrated database: TEST_DATABASE_URL=postgresql://... npm test
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

const DB = process.env.TEST_DATABASE_URL;

describe.skipIf(!DB)("analytics on Postgres (integration)", () => {
  let store: typeof import("@/cx/analytics/store");
  let q: typeof import("@/cx/analytics/queries");
  let prisma: (typeof import("@/lib/prisma"))["default"];
  const run = randomUUID().slice(0, 8);
  const doc = `doc_${run}`;
  const linkA = `linkA_${run}`;
  const linkB = `linkB_${run}`;
  const v1 = `view1_${run}`;
  const v2 = `view2_${run}`;
  const v3 = `view3_${run}`;
  const t0 = Date.UTC(2026, 10, 10, 9, 0, 0);

  beforeAll(async () => {
    process.env.POSTGRES_PRISMA_URL = DB;
    store = await import("@/cx/analytics/store");
    q = await import("@/cx/analytics/queries");
    prisma = (await import("@/lib/prisma")).default;
    const ev = (viewId: string, linkId: string, page: string, duration: number, offset: number) =>
      store.publishPageView({
        id: `${viewId}_${page}_${offset}`,
        linkId,
        documentId: doc,
        viewId,
        time: t0 + offset,
        duration,
        pageNumber: page,
        browser: "Chrome",
        os: "Mac OS",
        device: "Desktop",
        country: "DE",
      });
    // view 1 (link A): page 1 twice (re-visit), page 2 once
    await ev(v1, linkA, "1", 4000, 0);
    await ev(v1, linkA, "2", 3000, 5000);
    await ev(v1, linkA, "1", 1000, 9000);
    // view 2 (link A): page 1, 2, 3
    await ev(v2, linkA, "1", 2000, 60_000);
    await ev(v2, linkA, "2", 2000, 63_000);
    await ev(v2, linkA, "3", 6000, 66_000);
    // view 3 (link B): page 10 (numeric ordering check)
    await ev(v3, linkB, "10", 500, 120_000);
    // replaying an event id is ignored
    await ev(v1, linkA, "1", 4000, 0);
    await store.recordLinkViewTB({
      timestamp: new Date(t0).toISOString(),
      click_id: `click_${run}`,
      view_id: v1,
      link_id: linkA,
      document_id: doc,
      dataroom_id: null,
      country: "DE",
      city: "Berlin",
      browser: "Chrome",
      os: "Mac OS",
      device: "Desktop",
    });
  });

  afterAll(async () => {
    await prisma.pageViewEvent.deleteMany({ where: { documentId: doc } });
    await prisma.linkViewEvent.deleteMany({ where: { linkId: linkA } });
    await prisma.$disconnect();
  });

  it("total document duration sums every event once", async () => {
    const r = await q.getTotalDocumentDuration({ documentId: doc, excludedLinkIds: [], excludedViewIds: [], since: 0 });
    expect(r.data[0].sum_duration).toBe(4000 + 3000 + 1000 + 2000 + 2000 + 6000 + 500);
  });

  it("average time per page counts each view once per page", async () => {
    const r = await q.getTotalAvgPageDuration({ documentId: doc, excludedLinkIds: [], excludedViewIds: [], since: 0 });
    const byPage = Object.fromEntries(r.data.map((x) => [x.pageNumber, x.avg_duration]));
    expect(byPage["1"]).toBe((5000 + 2000) / 2); // view 1 spent 4000+1000 on page 1
    expect(byPage["2"]).toBe((3000 + 2000) / 2);
    expect(byPage["3"]).toBe(6000);
    expect(r.data.map((x) => x.pageNumber)).toEqual(["1", "2", "3", "10"]);
  });

  it("excludes links and views", async () => {
    const r = await q.getTotalDocumentDuration({ documentId: doc, excludedLinkIds: [linkB], excludedViewIds: [v2], since: 0 });
    expect(r.data[0].sum_duration).toBe(4000 + 3000 + 1000);
    const csv = await q.getTotalDocumentDuration({ documentId: doc, excludedLinkIds: `${linkB},${linkA}`, excludedViewIds: "", since: 0 });
    expect(csv.data[0].sum_duration).toBe(0);
  });

  it("per-view page durations and completion", async () => {
    const r = await q.getViewPageDuration({ documentId: doc, viewId: v1, since: 0 });
    expect(r.data).toEqual([
      { pageNumber: "1", sum_duration: 5000 },
      { pageNumber: "2", sum_duration: 3000 },
    ]);
    const c = await q.getViewCompletionStats({ documentId: doc, excludedViewIds: [], since: 0 });
    const pages = Object.fromEntries(c.data.map((x) => [x.viewId, x.pages_viewed]));
    expect(pages[v1]).toBe(2);
    expect(pages[v2]).toBe(3);
  });

  it("per-link totals and visitor totals", async () => {
    const l = await q.getTotalLinkDuration({ linkId: linkA, documentId: doc, excludedViewIds: [], since: 0 });
    expect(l.data[0]).toEqual({ sum_duration: 18000, view_count: 2 });
    const v = await q.getTotalViewerDuration({ viewIds: [v1, v3], since: 0 });
    expect(v.data[0].sum_duration).toBe(8500);
  });

  it("time windows apply", async () => {
    const r = await q.getTotalDocumentDuration({ documentId: doc, excludedLinkIds: [], excludedViewIds: [], since: t0 + 60_000, until: t0 + 70_000 });
    expect(r.data[0].sum_duration).toBe(10000);
  });

  it("visitor details come from the recorded visit", async () => {
    const ua = await q.getViewUserAgent({ viewId: v1 });
    expect(ua.data[0]).toMatchObject({ browser: "Chrome", os: "Mac OS", city: "Berlin" });
    const team = await q.getTotalTeamDuration({ documentIds: [doc], since: 0, until: Date.now() });
    expect(team.data[0].total_duration).toBe(18500);
    expect(team.data[0].unique_countries).toEqual(["DE"]);
  });
});
