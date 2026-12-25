// CyntrolX Docs (2026-11-14): visits of one document as CSV (first-party).
import { exportDocumentVisits } from "@/cx/analytics/export";

import { withTeamApi } from "@/lib/api/auth/with-session-team";
import { safeSlugify } from "@/lib/utils";

export default withTeamApi(
  async ({ req, res, teamId }) => {
    if (req.method !== "GET") {
      res.setHeader("Allow", ["GET"]);
      return res.status(405).end();
    }
    const { id } = req.query as { id: string };
    const result = await exportDocumentVisits({ teamId, documentId: id });
    if (!result) return res.status(404).json({ error: "Document not found" });
    const name = `${safeSlugify(result.documentName) || "document"}-visits.csv`;
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${name}"`);
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).send(result.csv);
  },
  { requiredPermissions: ["analytics.read"] },
);
