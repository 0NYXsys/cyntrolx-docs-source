// CyntrolX Docs - visitor geography from proxy headers only.
// No IP lookup service is called. Location is recorded only when the operator
// has put a proxy in front of the app that sets these headers and has opted in
// with TRUST_PROXY_GEO_HEADERS=true. Otherwise every field is undefined and
// analytics shows "Unknown".

export type GeoData = {
  continent?: string;
  country?: string;
  region?: string;
  city?: string;
  latitude?: string;
  longitude?: string;
};

type HeaderSource =
  | Headers
  | { get(name: string): string | null }
  | Record<string, string | string[] | undefined>;

const CANDIDATES: Record<keyof GeoData, string[]> = {
  continent: ["x-geo-continent", "cf-ipcontinent"],
  country: ["x-geo-country", "cloudfront-viewer-country", "cf-ipcountry"],
  region: [
    "x-geo-region",
    "cloudfront-viewer-country-region",
    "cf-region-code",
  ],
  city: ["x-geo-city", "cloudfront-viewer-city", "cf-ipcity"],
  latitude: ["x-geo-latitude", "cloudfront-viewer-latitude", "cf-iplatitude"],
  longitude: [
    "x-geo-longitude",
    "cloudfront-viewer-longitude",
    "cf-iplongitude",
  ],
};

function read(headers: HeaderSource, name: string): string | undefined {
  const value =
    typeof (headers as any).get === "function"
      ? (headers as any).get(name)
      : (headers as Record<string, string | string[] | undefined>)[name];
  const first = Array.isArray(value) ? value[0] : value;
  if (typeof first !== "string") return undefined;
  const trimmed = first.trim();
  if (!trimmed || trimmed.length > 120) return undefined;
  try {
    return decodeURIComponent(trimmed);
  } catch {
    return trimmed;
  }
}

export function geoHeadersTrusted(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.TRUST_PROXY_GEO_HEADERS === "true";
}

export function geoFromHeaders(
  headers: HeaderSource,
  env: Record<string, string | undefined> = process.env,
): GeoData {
  if (!geoHeadersTrusted(env)) return {};
  const geo: GeoData = {};
  for (const field of Object.keys(CANDIDATES) as (keyof GeoData)[]) {
    for (const header of CANDIDATES[field]) {
      const value = read(headers, header);
      // Cloudflare uses XX / T1 for unknown and Tor.
      if (value && value !== "XX" && value !== "T1") {
        geo[field] = value;
        break;
      }
    }
  }
  return geo;
}
