// Modified for CyntrolX Docs (2026-11-14): custom domains are not part of
// this build, so there is nothing to fetch; links use the install's address.
import { Domain } from "@prisma/client";

export function useDomains(_opts: { enabled?: boolean } = {}) {
  return {
    domains: [] as Domain[],
    loading: false,
    error: undefined as unknown,
  };
}
