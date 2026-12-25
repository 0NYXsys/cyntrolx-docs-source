// CyntrolX Docs - visit exports as CSV, built directly from the database.
// Exports are generated on request and streamed to the browser; nothing is
// stored and no job is queued.
import prisma from "@/lib/prisma";



/** Quote a CSV field and neutralise spreadsheet formula injection. */
export function csvField(value: unknown): string {
  if (value === null || value === undefined) return "";
  let text = value instanceof Date ? value.toISOString() : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(header: string[], rows: unknown[][]): string {
  return [header, ...rows].map((r) => r.map(csvField).join(",")).join("\r\n") + "\r\n";
}

export const DOCUMENT_EXPORT_HEADER = [
  "Viewed at (UTC)",
  "Viewer e-mail",
  "Viewer name",
  "E-mail verified",
  "Link",
  "Link ID",
  "View ID",
  "Time spent (s)",
  "Downloaded at (UTC)",
  "Country",
  "City",
  "Browser",
  "OS",
  "Device",
];

/** One row per view of a document (archived views excluded). */
export async function exportDocumentVisits(input: {
  teamId: string;
  documentId: string;
  maxRows?: number;
}): Promise<{ csv: string; rows: number; documentName: string } | null> {
  const document = await prisma.document.findFirst({
    where: { id: input.documentId, teamId: input.teamId },
    select: { name: true },
  });
  if (!document) return null;

  const views = await prisma.view.findMany({
    where: { documentId: input.documentId, isArchived: false },
    orderBy: { viewedAt: "desc" },
    take: input.maxRows ?? 50_000,
    select: {
      id: true,
      viewedAt: true,
      viewerEmail: true,
      viewerName: true,
      verified: true,
      downloadedAt: true,
      linkId: true,
      link: { select: { name: true } },
    },
  });

  const viewIds = views.map((v) => v.id);
  const [durations, agents] = await Promise.all([
    durationsByView(input.documentId, viewIds),
    prisma.linkViewEvent.findMany({
      where: { viewId: { in: viewIds } },
      select: {
        viewId: true,
        country: true,
        city: true,
        browser: true,
        os: true,
        device: true,
      },
    }),
  ]);
  const agentByView = new Map(agents.map((a) => [a.viewId, a]));

  const rows = views.map((v) => {
    const a = agentByView.get(v.id);
    return [
      v.viewedAt,
      v.viewerEmail,
      v.viewerName,
      v.verified ? "yes" : "no",
      v.link?.name ?? "",
      v.linkId,
      v.id,
      Math.round((durations.get(v.id) ?? 0) / 1000),
      v.downloadedAt,
      a?.country,
      a?.city,
      a?.browser,
      a?.os,
      a?.device,
    ];
  });
  return {
    csv: toCsv(DOCUMENT_EXPORT_HEADER, rows),
    rows: rows.length,
    documentName: document.name,
  };
}

async function durationsByView(documentId: string, viewIds: string[]) {
  const out = new Map<string, number>();
  if (viewIds.length === 0) return out;
  const rows = await prisma.pageViewEvent.groupBy({
    by: ["viewId"],
    where: { documentId, viewId: { in: viewIds } },
    _sum: { duration: true },
  });
  for (const r of rows) out.set(r.viewId, r._sum.duration ?? 0);
  return out;
}

export const DATAROOM_EXPORT_HEADER = [
  "Viewed at (UTC)",
  "Viewer e-mail",
  "Viewer name",
  "E-mail verified",
  "Link",
  "Link ID",
  "Data room view ID",
  "Documents opened",
  "Time spent (s)",
  "Downloaded at (UTC)",
];

/** One row per visit to a data room, with the documents opened in it. */
export async function exportDataroomVisits(input: {
  teamId: string;
  dataroomId: string;
  groupId?: string;
  maxRows?: number;
}): Promise<{ csv: string; rows: number; dataroomName: string } | null> {
  const dataroom = await prisma.dataroom.findFirst({
    where: { id: input.dataroomId, teamId: input.teamId },
    select: { name: true },
  });
  if (!dataroom) return null;

  const visits = await prisma.view.findMany({
    where: {
      dataroomId: input.dataroomId,
      viewType: "DATAROOM_VIEW",
      isArchived: false,
      ...(input.groupId ? { groupId: input.groupId } : {}),
    },
    orderBy: { viewedAt: "desc" },
    take: input.maxRows ?? 50_000,
    select: {
      id: true,
      viewedAt: true,
      viewerEmail: true,
      viewerName: true,
      verified: true,
      downloadedAt: true,
      linkId: true,
      link: { select: { name: true } },
    },
  });

  const visitIds = visits.map((v) => v.id);
  const documentViews = visitIds.length
    ? await prisma.view.findMany({
        where: { dataroomViewId: { in: visitIds }, viewType: "DOCUMENT_VIEW" },
        select: { id: true, dataroomViewId: true, documentId: true },
      })
    : [];

  const perVisit = new Map<string, { docs: Set<string>; viewIds: string[] }>();
  for (const dv of documentViews) {
    const key = dv.dataroomViewId!;
    const entry = perVisit.get(key) ?? { docs: new Set(), viewIds: [] };
    if (dv.documentId) entry.docs.add(dv.documentId);
    entry.viewIds.push(dv.id);
    perVisit.set(key, entry);
  }

  const allDocViewIds = documentViews.map((d) => d.id);
  const sums = allDocViewIds.length
    ? await prisma.pageViewEvent.groupBy({
        by: ["viewId"],
        where: { viewId: { in: allDocViewIds } },
        _sum: { duration: true },
      })
    : [];
  const durationByView = new Map(sums.map((s) => [s.viewId, s._sum.duration ?? 0]));

  const rows = visits.map((v) => {
    const entry = perVisit.get(v.id);
    const ms = (entry?.viewIds ?? []).reduce(
      (acc, id) => acc + (durationByView.get(id) ?? 0),
      0,
    );
    return [
      v.viewedAt,
      v.viewerEmail,
      v.viewerName,
      v.verified ? "yes" : "no",
      v.link?.name ?? "",
      v.linkId,
      v.id,
      entry?.docs.size ?? 0,
      Math.round(ms / 1000),
      v.downloadedAt,
    ];
  });
  return {
    csv: toCsv(DATAROOM_EXPORT_HEADER, rows),
    rows: rows.length,
    dataroomName: dataroom.name,
  };
}

