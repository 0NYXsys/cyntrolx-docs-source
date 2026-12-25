// CyntrolX Docs - client address behind the operator's proxies.
//
// X-Forwarded-For is a list the client can pre-fill, so only the entries added
// by our own proxies are trustworthy. TRUSTED_PROXY_HOPS is how many proxies
// sit in front of the app (an ALB alone is 1). The client address is the entry
// that many places from the right. With 0 hops the header is ignored.
type HeaderSource =
  | Headers
  | { get(name: string): string | null }
  | Record<string, string | string[] | undefined>;

function header(headers: HeaderSource, name: string): string | undefined {
  const raw =
    typeof (headers as any).get === "function"
      ? (headers as any).get(name)
      : (headers as Record<string, string | string[] | undefined>)[name];
  if (Array.isArray(raw)) return raw.join(",");
  return typeof raw === "string" ? raw : undefined;
}

export const FALLBACK_IP = "127.0.0.1";

export function trustedHops(env: Record<string, string | undefined> = process.env): number {
  const n = Number.parseInt(env.TRUSTED_PROXY_HOPS ?? "1", 10);
  return Number.isFinite(n) && n >= 0 ? n : 1;
}

const IP_LIKE = /^[0-9a-fA-F:.]{2,45}$/;

export function clientIp(
  headers: HeaderSource,
  env: Record<string, string | undefined> = process.env,
): string {
  const hops = trustedHops(env);
  if (hops > 0) {
    const list = (header(headers, "x-forwarded-for") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const candidate = list[list.length - hops];
    if (candidate && IP_LIKE.test(candidate)) return candidate;
  }
  return FALLBACK_IP;
}
