// Rewritten for CyntrolX Docs (2026-11-14) on the shared e-mail layout.
import React from "react";

import { EmailButton, EmailLayout, EmailText } from "./shared/layout";

export default function TeamInvitation({
  senderName = "Ana Keller",
  senderEmail = "ana.keller@northwind.example",
  teamName = "Northwind Security",
  url = "http://localhost:3000",
}: {
  senderName: string;
  senderEmail: string;
  teamName: string;
  url: string;
}) {
  return (
    <EmailLayout
      preview={`${senderName} invited you to ${teamName} on CyntrolX Docs`}
      eyebrow="Invitation"
      title={`Join ${teamName} on CyntrolX Docs`}
      footer="The invitation expires in 24 hours. If you did not expect it, ignore this e-mail."
    >
      <EmailText>
        {senderName} ({senderEmail}) invited you to the {teamName} workspace.
        Sign in with your organisation account to accept.
      </EmailText>
      <EmailButton href={url}>Accept invitation</EmailButton>
    </EmailLayout>
  );
}
