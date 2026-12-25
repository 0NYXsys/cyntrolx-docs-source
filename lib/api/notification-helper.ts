import { log } from "@/lib/utils";

// Modified for CyntrolX Docs (2026-11-14): the notification is queued on the
// local job queue instead of an HTTP call to a hosted function.
export default async function sendNotification({
  viewId,
  locationData,
}: {
  viewId: string;
  locationData: {
    continent: string | null;
    country: string;
    region: string;
    city: string;
  };
}) {
  const { notifyViewTask } = await import("@/cx/jobs/notify-view");
  try {
    await notifyViewTask.trigger(
      { viewId, locationData },
      { idempotencyKey: `notify-view:${viewId}`, tags: [`view_${viewId}`] },
    );
  } catch (error) {
    log({
      message: `Failed to queue view notification for viewId ${viewId}: ${error}`,
      type: "error",
    });
  }
}

export async function sendViewerInvitation({
  dataroomId,
  linkId,
  viewerIds,
  senderUserId,
}: {
  dataroomId: string;
  linkId: string;
  viewerIds: string[];
  senderUserId: string;
}) {
  for (var i = 0; i < viewerIds.length; ++i) {
    await fetch(
      `${process.env.NEXTAUTH_URL}/api/jobs/send-dataroom-view-invitation`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.INTERNAL_API_KEY}`,
        },
        body: JSON.stringify({
          dataroomId,
          linkId,
          viewerId: viewerIds[i],
          senderUserId,
        }),
      },
    )
      .then(() => {})
      .catch((error) => {
        log({
          message: `Failed to fetch dataroom viewer invite job. \n\n Error: ${error}`,
          type: "error",
          mention: true,
        });
      });
  }
  return;
}
