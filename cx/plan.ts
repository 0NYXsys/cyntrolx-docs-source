// CyntrolX Docs - plan model for self-hosted installs.
// There is no billing: every team runs on one plan with all features enabled.

export enum PlanEnum {
  Free = "free",
  Pro = "pro",
  Business = "business",
  DataRooms = "datarooms",
  DataRoomsPlus = "datarooms-plus",
  DataRoomsPremium = "datarooms-premium",
  DataRoomsUnlimited = "datarooms-unlimited",
}

/** The plan every team is created with and reported as. */
export const SELF_HOSTED_PLAN = PlanEnum.DataRoomsUnlimited;

export const PLAN_NAME_MAP: Record<string, string> = {
  free: "Self-hosted",
  starter: "Self-hosted",
  pro: "Self-hosted",
  trial: "Self-hosted",
  business: "Self-hosted",
  datarooms: "Self-hosted",
  "datarooms-plus": "Self-hosted",
  "datarooms-premium": "Self-hosted",
  "datarooms-unlimited": "Self-hosted",
};

/** Billing never pauses a team in a self-hosted install. */
export function isTeamPaused(_team?: unknown): boolean {
  return false;
}

export async function isTeamPausedById(_teamId?: string): Promise<boolean> {
  return false;
}
