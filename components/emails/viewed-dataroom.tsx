// Rewritten for CyntrolX Docs (2026-11-14) on the shared e-mail layout.
import React from "react";

import {
  EmailButton,
  EmailFacts,
  EmailLayout,
  EmailText,
  appLink,
} from "./shared/layout";

export default function ViewedDataroom({
  dataroomId = "cm3k9x2v40001",
  dataroomName = "Series B data room",
  linkName = "Investor access",
  viewerEmail = "lena.berg@contoso.example",
  locationString,
}: {
  dataroomId: string;
  dataroomName: string;
  linkName: string;
  viewerEmail: string | null;
  locationString?: string;
}) {
  const who = viewerEmail ?? "Someone";
  return (
    <EmailLayout
      preview={`${who} entered ${dataroomName}`}
      eyebrow="New visit"
      title={`${who} entered ${dataroomName}`}
      footer={
        <>
          You receive this e-mail because notifications are on for the link
          &ldquo;{linkName}&rdquo;. Turn them off in the link settings.
        </>
      }
    >
      <EmailText>
        The data room was opened through one of your shared links. Documents
        opened and time spent are in the room&apos;s analytics.
      </EmailText>
      <EmailFacts
        rows={[
          ["Visitor", who],
          ["Data room", dataroomName],
          ["Link", linkName],
          ...(locationString ? ([["Location", locationString]] as [string, string][]) : []),
        ]}
      />
      <EmailButton href={appLink(`/datarooms/${dataroomId}/analytics`)}>
        Open data room analytics
      </EmailButton>
    </EmailLayout>
  );
}
