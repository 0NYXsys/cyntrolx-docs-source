// Rewritten for CyntrolX Docs (2026-11-14): the export is generated on
// request and downloaded directly; no background job or e-mail.
import { ExportCsvDialog } from "@/components/shared/export-csv-dialog";

export function ExportVisitsModal({
  teamId,
  dataroomId,
  dataroomName,
  groupId,
  groupName,
  onClose,
}: {
  teamId: string;
  dataroomId: string;
  dataroomName: string;
  groupId?: string;
  groupName?: string;
  onClose: () => void;
}) {
  const url = groupId
    ? `/api/teams/${teamId}/datarooms/${dataroomId}/groups/${groupId}/export-visits`
    : `/api/teams/${teamId}/datarooms/${dataroomId}/export-visits`;
  return (
    <ExportCsvDialog
      title="Export visits"
      description={
        groupId
          ? `Visits of the group “${groupName ?? ""}” in “${dataroomName}” as a CSV file.`
          : `All visits of “${dataroomName}” as a CSV file.`
      }
      url={url}
      onClose={onClose}
    />
  );
}
