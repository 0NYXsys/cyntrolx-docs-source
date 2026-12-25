// Rewritten for CyntrolX Docs (2026-11-14) on the shared e-mail layout.
import React from "react";

import {
  EmailButton,
  EmailFacts,
  EmailLayout,
  EmailText,
  appLink,
} from "./shared/layout";

export default function DataroomUploadNotification({
  dataroomId = "cm3k9x2v40001",
  dataroomName = "Series B data room",
  uploaderEmail = "lena.berg@contoso.example",
  documentNames = ["signed-nda.pdf"],
  linkName = "Investor access",
}: {
  dataroomId: string;
  dataroomName: string;
  uploaderEmail: string | null;
  documentNames: string[];
  linkName: string;
}) {
  return (
    <EmailLayout
      preview={`New upload in ${dataroomName}`}
      eyebrow="Visitor upload"
      title={`${uploaderEmail ?? "A visitor"} uploaded to ${dataroomName}`}
    >
      <EmailText>
        {documentNames.length === 1
          ? "A file was uploaded through a shared link."
          : `${documentNames.length} files were uploaded through a shared link.`}
      </EmailText>
      <EmailFacts
        rows={[
          ["Files", documentNames.join(", ")],
          ["Link", linkName],
        ]}
      />
      <EmailButton href={appLink(`/datarooms/${dataroomId}/documents`)}>
        Review the uploads
      </EmailButton>
    </EmailLayout>
  );
}
