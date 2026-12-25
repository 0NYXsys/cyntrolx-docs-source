// CyntrolX Docs - "someone viewed your document" e-mail, run as a background
// job so the viewer's request never waits on SMTP.
import { sendViewedDataroomEmail } from "@/lib/emails/send-viewed-dataroom";
import { sendViewedDocumentEmail } from "@/lib/emails/send-viewed-document";
import { dispatchNotification } from "@/lib/notifications/dispatch";
import prisma from "@/lib/prisma";
import type { TeamNotificationType } from "@/lib/zod/schemas/notifications";

import { logger, task } from "./index";

export type ViewLocation = {
  continent: string | null;
  country: string;
  region: string;
  city: string;
};

export type NotifyViewPayload = { viewId: string; locationData?: ViewLocation };

/** "City, Region, Country" from whatever parts are known; null if none are. */
export function formatLocation(loc?: ViewLocation | null): string | null {
  if (!loc) return null;
  const known = (v?: string | null) => (v && v !== "Unknown" ? v : null);
  const parts = [known(loc.city), known(loc.region), known(loc.country)].filter(
    Boolean,
  ) as string[];
  return parts.length ? parts.join(", ") : null;
}

/** True when the viewer's e-mail domain is on the team's ignore list. */
export function isIgnoredViewer(
  viewerEmail: string | null,
  ignoredDomains: string[] | null | undefined,
): boolean {
  if (!viewerEmail || !ignoredDomains?.length) return false;
  const domain = viewerEmail.split("@").pop()?.toLowerCase();
  if (!domain) return false;
  return ignoredDomains
    .map((d) => (d.startsWith("@") ? d.slice(1) : d).toLowerCase())
    .includes(domain);
}

export type NotifyResult =
  | { sent: true; recipients: number }
  | { sent: false; reason: "not-found" | "ignored-domain" | "no-recipients" };

export async function sendViewNotification({
  viewId,
  locationData,
}: NotifyViewPayload): Promise<NotifyResult> {
  const view = await prisma.view.findUnique({
    where: { id: viewId },
    select: {
      viewType: true,
      viewerEmail: true,
      linkId: true,
      link: { select: { name: true, ownerId: true } },
      document: { select: { teamId: true, id: true, name: true, ownerId: true } },
      dataroom: { select: { teamId: true, id: true, name: true } },
      team: { select: { ignoredDomains: true } },
    },
  });
  if (!view) return { sent: false, reason: "not-found" };

  if (isIgnoredViewer(view.viewerEmail, view.team?.ignoredDomains)) {
    return { sent: false, reason: "ignored-domain" };
  }

  const isDocument = view.viewType === "DOCUMENT_VIEW";
  const teamId = (isDocument ? view.document?.teamId : view.dataroom?.teamId) ?? null;
  if (!teamId) return { sent: false, reason: "not-found" };

  const notificationType: TeamNotificationType = isDocument
    ? "DOCUMENT_VIEW"
    : "DATAROOM_VIEW";
  const recipients = await dispatchNotification({
    teamId,
    notificationType,
    linkOwnerId: view.link?.ownerId,
    documentOwnerId: view.document?.ownerId,
  });
  if (recipients.length === 0) return { sent: false, reason: "no-recipients" };

  const [primary, ...rest] = recipients;
  const cc = rest.map((r) => r.email);
  const linkName = view.link?.name || `Link #${view.linkId.slice(-5)}`;
  const locationString = formatLocation(locationData) ?? undefined;

  if (isDocument) {
    await sendViewedDocumentEmail({
      ownerEmail: primary.email,
      documentId: view.document!.id,
      documentName: view.document!.name,
      linkName,
      viewerEmail: view.viewerEmail,
      teamMembers: cc,
      locationString,
    });
  } else {
    await sendViewedDataroomEmail({
      ownerEmail: primary.email,
      dataroomId: view.dataroom!.id,
      dataroomName: view.dataroom!.name,
      viewerEmail: view.viewerEmail,
      linkName,
      teamMembers: cc,
      locationString,
    });
  }
  return { sent: true, recipients: recipients.length };
}

export const notifyViewTask = task<NotifyViewPayload, NotifyResult>({
  id: "notify-view",
  retry: { maxAttempts: 3 },
  run: async (payload) => {
    const result = await sendViewNotification(payload);
    logger.info("view notification", { viewId: payload.viewId, ...result });
    return result;
  },
});
