// Rewritten for CyntrolX Docs (2026-11-14) on the shared e-mail layout.
import React from "react";

import {
  EmailButton,
  EmailFacts,
  EmailLayout,
  EmailText,
  appLink,
} from "./shared/layout";

export default function ViewedDocument({
  documentId = "cm3k9x2v40001",
  documentName = "assessment-summary.pdf",
  linkName = "Contoso board pack",
  viewerEmail = "lena.berg@contoso.example",
  locationString,
}: {
  documentId: string;
  documentName: string;
  linkName: string;
  viewerEmail: string | null;
  locationString?: string;
}) {
  const who = viewerEmail ?? "Someone";
  return (
    <EmailLayout
      preview={`${who} viewed ${documentName}`}
      eyebrow="New visit"
      title={`${who} opened ${documentName}`}
      footer={
        <>
          You receive this e-mail because notifications are on for the link
          &ldquo;{linkName}&rdquo;. Turn them off in the link settings.
        </>
      }
    >
      <EmailText>
        The document was opened through one of your shared links. Time spent
        on each page is available in the document&apos;s analytics.
      </EmailText>
      <EmailFacts
        rows={[
          ["Visitor", who],
          ["Document", documentName],
          ["Link", linkName],
          ...(locationString ? ([["Location", locationString]] as [string, string][]) : []),
        ]}
      />
      <EmailButton href={appLink(`/documents/${documentId}`)}>
        Open document analytics
      </EmailButton>
    </EmailLayout>
  );
}
