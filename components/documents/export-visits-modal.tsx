// Rewritten for CyntrolX Docs (2026-11-14): the export is generated on
// request and downloaded directly; no background job or e-mail.
import { Document } from "@prisma/client";

import { ExportCsvDialog } from "@/components/shared/export-csv-dialog";

export function ExportVisitsModal({
  document,
  teamId,
  onClose,
}: {
  document: Pick<Document, "id" | "name">;
  teamId: string;
  onClose: () => void;
}) {
  return (
    <ExportCsvDialog
      title="Export visits"
      description={`All visits of “${document.name}” as a CSV file.`}
      url={`/api/teams/${teamId}/documents/${document.id}/export-visits`}
      onClose={onClose}
    />
  );
}
