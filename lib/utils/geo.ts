import { geoFromHeaders } from "@/cx/analytics/geo";

import { Geo } from "../types";

// Modified for CyntrolX Docs (2026-11-14): geography comes only from headers
// set by the operator's own proxy; there is no placeholder location.

export function getGeoData(headers: {
  [key: string]: string | string[] | undefined;
}): Geo {
  return geoFromHeaders(headers);
}

export const UNKNOWN_GEO_DATA: {
  continent?: string;
  city?: string;
  region?: string;
  country?: string;
  latitude?: string;
  longitude?: string;
} = {};

/** @deprecated kept for call-site compatibility; carries no location. */
export const LOCALHOST_GEO_DATA = UNKNOWN_GEO_DATA;

export const LOCALHOST_IP = "127.0.0.1";
