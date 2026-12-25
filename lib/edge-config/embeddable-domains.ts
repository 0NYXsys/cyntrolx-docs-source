// Modified for CyntrolX Docs (2026-11-14): the allowlist comes from
// EMBEDDABLE_DOMAINS (comma-separated hostnames; a leading dot matches
// subdomains) instead of a hosted key-value store.
import { embeddableDomains, hostMatches } from "@/cx/settings";

export const getEmbeddableDomains = async (): Promise<string[]> =>
  embeddableDomains();

/** True when the URL is HTTPS and its hostname is on the allowlist. */
export const isEmbeddableUrl = async (
  url: string | null | undefined,
): Promise<boolean> => {
  if (!url) return false;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  return embeddableDomains().some((host) => hostMatches(parsed.hostname, host));
};
