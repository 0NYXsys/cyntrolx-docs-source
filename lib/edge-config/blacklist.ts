// Modified for CyntrolX Docs (2026-11-14): the block list comes from
// BLOCKED_EMAIL_PATTERNS instead of a hosted key-value store.
import { blockedEmailPatterns } from "@/cx/settings";

export const isBlacklistedEmail = async (email: string) => {
  const pattern = blockedEmailPatterns();
  return pattern ? pattern.test(email) : false;
};
