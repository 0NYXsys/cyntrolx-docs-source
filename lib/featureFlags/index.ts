// Modified for CyntrolX Docs (2026-11-14): optional features are switched on
// for the whole install with FEATURE_FLAGS (see cx/settings.ts) instead of
// per-team lists in a hosted key-value store. Features that belonged to the
// upstream commercial code are always off.
import { enabledFeatures } from "@/cx/settings";

export type BetaFeatures =
  | "tokens"
  | "incomingWebhooks"
  | "roomChangeNotifications"
  | "webhooks"
  | "conversations"
  | "dataroomUpload"
  | "inDocumentLinks"
  | "usStorage"
  | "dataroomIndex"
  | "dataroomFreeze"
  | "slack"
  | "annotations"
  | "dataroomInvitations"
  | "workflows"
  | "ai"
  | "sso"
  | "textSelection"
  | "redaction"
  | "requestList"
  | "logoOnAccessForm"
  | "htmlDocuments"
  | "hideFooterOnAccessForm"
  | "customPrivacyUrl";

const ALL: BetaFeatures[] = [
  "tokens",
  "incomingWebhooks",
  "roomChangeNotifications",
  "webhooks",
  "conversations",
  "dataroomUpload",
  "inDocumentLinks",
  "usStorage",
  "dataroomIndex",
  "dataroomFreeze",
  "slack",
  "annotations",
  "dataroomInvitations",
  "workflows",
  "ai",
  "sso",
  "textSelection",
  "redaction",
  "requestList",
  "logoOnAccessForm",
  "htmlDocuments",
  "hideFooterOnAccessForm",
  "customPrivacyUrl",
];

export const getFeatureFlags = async (_opts: { teamId?: string } = {}) => {
  const on = enabledFeatures() as Set<string>;
  return Object.fromEntries(ALL.map((f) => [f, on.has(f)])) as Record<
    BetaFeatures,
    boolean
  >;
};
