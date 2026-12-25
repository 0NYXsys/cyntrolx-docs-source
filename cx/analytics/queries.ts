// CyntrolX Docs - view analytics on Postgres: the queries the dashboard needs.
// Every function returns `{ data: Row[] }`. Durations are milliseconds.
import { Prisma } from "@prisma/client";

import prisma from "@/lib/prisma";

const FAR_FUTURE = 9_999_999_999_999;

/** Accepts "a,b,c" or ["a","b"]; drops blanks. */
export function idList(value: string | string[] | undefined | null): string[] {
  if (!value) return [];
  const parts = Array.isArray(value) ? value : value.split(",");
  return parts.map((p) => p.trim()).filter(Boolean);
}

/** `col NOT IN (...)`, or TRUE when there is nothing to exclude. */
function notIn(column: Prisma.Sql, ids: string[]): Prisma.Sql {
  return ids.length === 0
    ? Prisma.sql`TRUE`
    : Prisma.sql`${column} NOT IN (${Prisma.join(ids)})`;
}

/** `col IN (...)`, or FALSE when the list is empty. */
function isIn(column: Prisma.Sql, ids: string[]): Prisma.Sql {
  return ids.length === 0
    ? Prisma.sql`FALSE`
    : Prisma.sql`${column} IN (${Prisma.join(ids)})`;
}

const num = (v: unknown): number => (v === null || v === undefined ? 0 : Number(v));

/** Average time per page, where each view counts once per page. */
export async function getTotalAvgPageDuration(p: {
  documentId: string;
  excludedLinkIds: string | string[];
  excludedViewIds: string | string[];
  since: number;
  until?: number;
}) {
  const rows = await prisma.$queryRaw<
    { versionNumber: number; pageNumber: string; avg_duration: unknown }[]
  >(Prisma.sql`
    SELECT "versionNumber", "pageNumber", AVG(per_view) AS avg_duration
    FROM (
      SELECT "versionNumber", "pageNumber", "viewId", SUM("duration") AS per_view
      FROM "cx_page_view_events"
      WHERE "documentId" = ${p.documentId}
        AND "time" >= ${BigInt(p.since)}
        AND "time" <= ${BigInt(p.until ?? FAR_FUTURE)}
        AND ${notIn(Prisma.sql`"linkId"`, idList(p.excludedLinkIds))}
        AND ${notIn(Prisma.sql`"viewId"`, idList(p.excludedViewIds))}
      GROUP BY "versionNumber", "pageNumber", "viewId"
    ) t
    GROUP BY "versionNumber", "pageNumber"
    ORDER BY "versionNumber" ASC,
             (CASE WHEN "pageNumber" ~ '^[0-9]+$' THEN "pageNumber"::int END) ASC NULLS LAST,
             "pageNumber" ASC
  `);
  return {
    data: rows.map((r) => ({
      versionNumber: Number(r.versionNumber),
      pageNumber: r.pageNumber,
      avg_duration: num(r.avg_duration),
    })),
  };
}

/** Time per page for one view. */
export async function getViewPageDuration(p: {
  documentId: string;
  viewId: string;
  since: number;
  until?: number;
}) {
  const rows = await prisma.$queryRaw<
    { pageNumber: string; sum_duration: unknown }[]
  >(Prisma.sql`
    SELECT "pageNumber", SUM("duration") AS sum_duration
    FROM "cx_page_view_events"
    WHERE "documentId" = ${p.documentId}
      AND "viewId" = ${p.viewId}
      AND "time" >= ${BigInt(p.since)}
      AND "time" <= ${BigInt(p.until ?? FAR_FUTURE)}
    GROUP BY "pageNumber"
    ORDER BY (CASE WHEN "pageNumber" ~ '^[0-9]+$' THEN "pageNumber"::int END) ASC NULLS LAST,
             "pageNumber" ASC
  `);
  return {
    data: rows.map((r) => ({
      pageNumber: r.pageNumber,
      sum_duration: num(r.sum_duration),
    })),
  };
}

/** Distinct pages seen per view, for completion rate. */
export async function getViewCompletionStats(p: {
  documentId: string;
  excludedViewIds: string | string[];
  since: number;
}) {
  const rows = await prisma.$queryRaw<
    { viewId: string; versionNumber: number; pages_viewed: unknown }[]
  >(Prisma.sql`
    SELECT "viewId", "versionNumber", COUNT(DISTINCT "pageNumber") AS pages_viewed
    FROM "cx_page_view_events"
    WHERE "documentId" = ${p.documentId}
      AND "time" >= ${BigInt(p.since)}
      AND ${notIn(Prisma.sql`"viewId"`, idList(p.excludedViewIds))}
    GROUP BY "viewId", "versionNumber"
  `);
  return {
    data: rows.map((r) => ({
      viewId: r.viewId,
      versionNumber: Number(r.versionNumber),
      pages_viewed: num(r.pages_viewed),
    })),
  };
}

export async function getTotalDocumentDuration(p: {
  documentId: string;
  excludedLinkIds: string | string[];
  excludedViewIds: string | string[];
  since: number;
  until?: number;
}) {
  const rows = await prisma.$queryRaw<{ sum_duration: unknown }[]>(Prisma.sql`
    SELECT COALESCE(SUM("duration"), 0) AS sum_duration
    FROM "cx_page_view_events"
    WHERE "documentId" = ${p.documentId}
      AND "time" >= ${BigInt(p.since)}
      AND "time" <= ${BigInt(p.until ?? FAR_FUTURE)}
      AND ${notIn(Prisma.sql`"linkId"`, idList(p.excludedLinkIds))}
      AND ${notIn(Prisma.sql`"viewId"`, idList(p.excludedViewIds))}
  `);
  return { data: [{ sum_duration: num(rows[0]?.sum_duration) }] };
}

export async function getTotalLinkDuration(p: {
  linkId: string;
  documentId: string;
  excludedViewIds: string | string[];
  since: number;
  until?: number;
}) {
  const rows = await prisma.$queryRaw<
    { sum_duration: unknown; view_count: unknown }[]
  >(Prisma.sql`
    SELECT COALESCE(SUM("duration"), 0) AS sum_duration,
           COUNT(DISTINCT "viewId") AS view_count
    FROM "cx_page_view_events"
    WHERE "linkId" = ${p.linkId}
      AND "documentId" = ${p.documentId}
      AND "time" >= ${BigInt(p.since)}
      AND "time" <= ${BigInt(p.until ?? FAR_FUTURE)}
      AND ${notIn(Prisma.sql`"viewId"`, idList(p.excludedViewIds))}
  `);
  return {
    data: [
      {
        sum_duration: num(rows[0]?.sum_duration),
        view_count: num(rows[0]?.view_count),
      },
    ],
  };
}

export async function getTotalViewerDuration(p: {
  viewIds: string | string[];
  since: number;
  until?: number;
}) {
  const rows = await prisma.$queryRaw<{ sum_duration: unknown }[]>(Prisma.sql`
    SELECT COALESCE(SUM("duration"), 0) AS sum_duration
    FROM "cx_page_view_events"
    WHERE ${isIn(Prisma.sql`"viewId"`, idList(p.viewIds))}
      AND "time" >= ${BigInt(p.since)}
      AND "time" <= ${BigInt(p.until ?? FAR_FUTURE)}
  `);
  return { data: [{ sum_duration: num(rows[0]?.sum_duration) }] };
}

/** Where a view came from and what it used. Empty when nothing was recorded. */
export async function getViewUserAgent(p: { viewId: string }) {
  const row = await prisma.linkViewEvent.findFirst({
    where: { viewId: p.viewId },
    orderBy: { timestamp: "asc" },
    select: { country: true, city: true, browser: true, os: true, device: true },
  });
  return { data: row ? [row] : [] };
}

/** Older rows carry the same fields on the page-view event. */
export async function getViewUserAgent_v2(p: {
  documentId: string;
  viewId: string;
  since: number;
}) {
  const row = await prisma.pageViewEvent.findFirst({
    where: {
      documentId: p.documentId,
      viewId: p.viewId,
      time: { gte: BigInt(p.since) },
    },
    orderBy: { time: "asc" },
    select: { country: true, city: true, browser: true, os: true, device: true },
  });
  return { data: row ? [row] : [] };
}

export async function getTotalDataroomDuration(p: {
  dataroomId: string;
  excludedLinkIds: string | string[];
  excludedViewIds: string | string[];
  since: number;
  until?: number;
}) {
  const rows = await prisma.$queryRaw<
    { viewId: string; sum_duration: unknown }[]
  >(Prisma.sql`
    SELECT "viewId", SUM("duration") AS sum_duration
    FROM "cx_page_view_events"
    WHERE "dataroomId" = ${p.dataroomId}
      AND "time" >= ${BigInt(p.since)}
      AND "time" <= ${BigInt(p.until ?? FAR_FUTURE)}
      AND ${notIn(Prisma.sql`"linkId"`, idList(p.excludedLinkIds))}
      AND ${notIn(Prisma.sql`"viewId"`, idList(p.excludedViewIds))}
    GROUP BY "viewId"
  `);
  return {
    data: rows.map((r) => ({
      viewId: r.viewId,
      sum_duration: num(r.sum_duration),
    })),
  };
}

export async function getDocumentDurationPerViewer(p: {
  documentId: string;
  viewIds: string | string[];
}) {
  const rows = await prisma.$queryRaw<{ sum_duration: unknown }[]>(Prisma.sql`
    SELECT COALESCE(SUM("duration"), 0) AS sum_duration
    FROM "cx_page_view_events"
    WHERE "documentId" = ${p.documentId}
      AND ${isIn(Prisma.sql`"viewId"`, idList(p.viewIds))}
  `);
  return { data: [{ sum_duration: num(rows[0]?.sum_duration) }] };
}

export async function getDataroomViewDocumentStats(p: {
  viewIds: string | string[];
}) {
  const rows = await prisma.$queryRaw<
    {
      viewId: string;
      documentId: string;
      sum_duration: unknown;
      pages_viewed: unknown;
    }[]
  >(Prisma.sql`
    SELECT "viewId", "documentId",
           SUM("duration") AS sum_duration,
           COUNT(DISTINCT "pageNumber") AS pages_viewed
    FROM "cx_page_view_events"
    WHERE ${isIn(Prisma.sql`"viewId"`, idList(p.viewIds))}
    GROUP BY "viewId", "documentId"
  `);
  return {
    data: rows.map((r) => ({
      viewId: r.viewId,
      documentId: r.documentId,
      sum_duration: num(r.sum_duration),
      pages_viewed: num(r.pages_viewed),
    })),
  };
}

/** Total viewing time and distinct visitor countries across documents. */
export async function getTotalTeamDuration(p: {
  documentIds: string | string[];
  since: number;
  until: number;
}) {
  const ids = idList(p.documentIds);
  if (ids.length === 0) {
    return { data: [{ total_duration: 0, unique_countries: [] as string[] }] };
  }
  const [duration, countries] = await Promise.all([
    prisma.$queryRaw<{ total_duration: unknown }[]>(Prisma.sql`
      SELECT COALESCE(SUM("duration"), 0) AS total_duration
      FROM "cx_page_view_events"
      WHERE "documentId" IN (${Prisma.join(ids)})
        AND "time" >= ${BigInt(p.since)}
        AND "time" < ${BigInt(p.until)}
    `),
    prisma.$queryRaw<{ country: string }[]>(Prisma.sql`
      SELECT DISTINCT "country"
      FROM "cx_link_view_events"
      WHERE "documentId" IN (${Prisma.join(ids)})
        AND "timestamp" >= ${new Date(p.since)}
        AND "timestamp" < ${new Date(Math.min(p.until, 8.64e15))}
        AND "country" NOT IN ('Unknown', '')
      ORDER BY "country"
    `),
  ]);
  return {
    data: [
      {
        total_duration: num(duration[0]?.total_duration),
        unique_countries: countries.map((c) => c.country),
      },
    ],
  };
}

export async function getClickEventsByView(p: {
  document_id: string;
  view_id: string;
}) {
  const rows = await prisma.linkClickEvent.findMany({
    where: { documentId: p.document_id, viewId: p.view_id },
    orderBy: { timestamp: "asc" },
  });
  return {
    data: rows.map((r) => ({
      timestamp: r.timestamp.toISOString(),
      document_id: r.documentId,
      dataroom_id: r.dataroomId,
      view_id: r.viewId,
      page_number: r.pageNumber,
      version_number: r.versionNumber,
      href: r.href,
    })),
  };
}

export async function getVideoEventsByDocument(p: { document_id: string }) {
  const rows = await prisma.videoViewEvent.findMany({
    where: { documentId: p.document_id },
    orderBy: { timestamp: "asc" },
  });
  return {
    data: rows.map((r) => ({
      timestamp: r.timestamp.toISOString(),
      view_id: r.viewId,
      event_type: r.eventType as any,
      start_time: r.startTime,
      end_time: r.endTime,
      playback_rate: r.playbackRate,
      volume: r.volume,
      is_muted: r.isMuted,
      is_focused: r.isFocused,
      is_fullscreen: r.isFullscreen,
    })),
  };
}

export async function getVideoEventsByView(p: {
  document_id: string;
  view_id: string;
}) {
  const rows = await prisma.videoViewEvent.findMany({
    where: { documentId: p.document_id, viewId: p.view_id },
    orderBy: { timestamp: "asc" },
  });
  return {
    data: rows.map((r) => ({
      timestamp: r.timestamp.toISOString(),
      event_type: r.eventType,
      start_time: r.startTime,
      end_time: r.endTime,
    })),
  };
}
