// Modified for CyntrolX Docs (2026-11-14): the client address is taken from
// the entries our own proxies appended to X-Forwarded-For (see cx/net.ts),
// so a visitor cannot choose the address used for rate limits and watermarks.
import { clientIp } from "@/cx/net";

export function getIpAddress(
  headers:
    | Headers
    | { get(name: string): string | null }
    | { [key: string]: string | string[] | undefined },
): string {
  return clientIp(headers);
}
