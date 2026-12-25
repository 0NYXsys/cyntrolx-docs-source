// Rewritten for CyntrolX Docs (2026-11-14) on the shared e-mail layout.
import React from "react";

import { EmailButton, EmailLayout, EmailText } from "./shared/layout";

interface ConfirmEmailChangeProps {
  email: string;
  newEmail: string;
  confirmUrl: string;
}

export function ConfirmEmailChange({
  email = "ana.keller@northwind.example",
  newEmail = "ana@northwind.example",
  confirmUrl = "http://localhost:3000",
}: ConfirmEmailChangeProps) {
  return (
    <EmailLayout
      preview="Confirm your new e-mail address"
      eyebrow="Account"
      title="Confirm your new e-mail address"
      footer="If you did not ask for this change, ignore this e-mail; nothing changes."
    >
      <EmailText>
        A change from {email} to {newEmail} was requested for your CyntrolX
        Docs account.
      </EmailText>
      <EmailButton href={confirmUrl}>Confirm e-mail change</EmailButton>
    </EmailLayout>
  );
}

export default ConfirmEmailChange;
