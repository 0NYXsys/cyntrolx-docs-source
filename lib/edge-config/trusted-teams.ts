// Modified for CyntrolX Docs (2026-11-14): trusted teams come from
// TRUSTED_TEAM_IDS instead of a hosted key-value store.
import { trustedTeamIds } from "@/cx/settings";

export const isTrustedTeam = async (teamId: string): Promise<boolean> =>
  trustedTeamIds().has(teamId);

/** Keywords that block embedded links (BLOCKED_LINK_KEYWORDS). */
export { blockedLinkKeywords } from "@/cx/settings";
