// Rewritten for CyntrolX Docs (2026-11-14) on the shared e-mail layout.
import React from "react";

import { Link, Text } from "react-email";

import { EmailButton, EmailLayout, EmailText, emailColors } from "./shared/layout";

type DocumentChange = {
  documentName: string;
};

export default function DataroomDigestNotification({
  dataroomName = "Series B data room",
  documents = [
    { documentName: "assessment-summary.pdf" },
    { documentName: "pentest-report-2026-11.pdf" },
  ],
  senderEmail = "ana.keller@northwind.example",
  url = "http://localhost:3000/view/cm3k9x2v40001",
  preferencesUrl = "http://localhost:3000/notification-preferences",
  frequency = "daily",
}: {
  dataroomName: string;
  documents: DocumentChange[];
  senderEmail: string | null;
  url: string;
  preferencesUrl: string;
  frequency: "daily" | "weekly" | "instant";
}) {
  const period = frequency === "weekly" ? "this week" : frequency === "daily" ? "today" : "recently";
  return (
    <EmailLayout
      preview={`${documents.length} new in ${dataroomName}`}
      eyebrow={frequency === "weekly" ? "Weekly digest" : "Daily digest"}
      title={`${documents.length} new ${documents.length === 1 ? "document" : "documents"} in ${dataroomName}`}
      footer={
        <>
          You receive this digest because you follow this data room.{" "}
          <Link href={preferencesUrl} style={{ color: emailColors.link }}>Change how often</Link>.
        </>
      }
    >
      <EmailText>
        {senderEmail ?? "The data room owner"} added these {period}:
      </EmailText>
      {documents.map((d) => (
        <Text
          key={d.documentName}
          style={{
            margin: "0 0 6px",
            fontSize: "14px",
            color: emailColors.ink,
            borderLeft: `2px solid ${emailColors.violet}`,
            paddingLeft: "10px",
          }}
        >
          {d.documentName}
        </Text>
      ))}
      <EmailButton href={url}>Open the data room</EmailButton>
    </EmailLayout>
  );
}
