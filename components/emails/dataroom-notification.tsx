// Rewritten for CyntrolX Docs (2026-11-14) on the shared e-mail layout.
import React from "react";

import { Link } from "react-email";

import { EmailButton, EmailLayout, EmailText, emailColors } from "./shared/layout";

export default function DataroomNotification({
  dataroomName = "Series B data room",
  documentName = "assessment-summary.pdf",
  senderEmail = "ana.keller@northwind.example",
  url = "http://localhost:3000/view/cm3k9x2v40001",
  unsubscribeUrl = "http://localhost:3000/unsubscribe",
}: {
  dataroomName: string;
  documentName: string | undefined;
  senderEmail: string | null;
  url: string;
  unsubscribeUrl: string;
}) {
  return (
    <EmailLayout
      preview={`New document in ${dataroomName}`}
      eyebrow="Data room update"
      title={`New document in ${dataroomName}`}
      footer={
        <>
          You receive this e-mail because you have access to this data room.{" "}
          <Link href={unsubscribeUrl} style={{ color: emailColors.link }}>Stop these e-mails</Link>.
        </>
      }
    >
      <EmailText>
        {senderEmail ?? "The data room owner"} added{" "}
        <strong>{documentName ?? "a document"}</strong>.
      </EmailText>
      <EmailButton href={url}>Open the data room</EmailButton>
    </EmailLayout>
  );
}
