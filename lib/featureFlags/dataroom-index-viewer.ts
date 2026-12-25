// Modified for CyntrolX Docs (2026-11-14): hierarchical numbering is an
// install-wide option (FEATURE_FLAGS=dataroomIndex), not a plan tier.
import { getFeatureFlags } from "@/lib/featureFlags";

export async function resolveDataroomIndexEnabledForViewer(opts: {
  teamId: string | null | undefined;
  teamPlan?: string | null | undefined;
}): Promise<boolean> {
  const flags = await getFeatureFlags({ teamId: opts.teamId || undefined });
  return Boolean(flags.dataroomIndex);
}
