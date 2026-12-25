// Modified for CyntrolX Docs (2026-11-14): no product telemetry. The upstream
// build sent usage events to hosted analytics services; a self-hosted install
// sends nothing. The functions remain so call sites need no changes.
import type { AnalyticsEvents } from "@/lib/types";

export function useAnalytics() {
  return {
    capture: (_event: string, _properties?: Record<string, unknown>) => {},
    identify: (_distinctId?: string, _properties?: Record<string, unknown>) => {},
  };
}

export const identifyUser = async (_userId: string) => {};
export const trackAnalytics = async (_args: AnalyticsEvents) => {};
