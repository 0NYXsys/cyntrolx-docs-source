// Modified for CyntrolX Docs (2026-11-14): a self-hosted install has no
// billing. Every team runs on one plan with every core feature enabled, so the
// hook answers from constants instead of calling a billing API. Operator caps
// live in cx/limits.
import { PLAN_NAME_MAP, SELF_HOSTED_PLAN } from "@/cx/plan";

export type BasePlan =
  | "free"
  | "starter"
  | "pro"
  | "trial"
  | "business"
  | "datarooms"
  | "datarooms-plus"
  | "datarooms-premium"
  | "datarooms-unlimited";

const PLAN: BasePlan = SELF_HOSTED_PLAN as BasePlan;

const STATE = {
  plan: PLAN,
  planName: PLAN_NAME_MAP[PLAN],
  originalPlan: PLAN as string,
  trial: null as string | null,
  isTrial: false,
  isOldAccount: false,
  isCustomer: true,
  isAnnualPlan: false,
  startsAt: null as Date | null,
  endsAt: null as Date | null,
  cancelledAt: null as Date | null,
  trialEndsAt: null as Date | null,
  pausedAt: null as Date | null,
  isPaused: false,
  isCancelled: false,
  pauseStartsAt: null as Date | null,
  pauseEndsAt: null as Date | null,
  discount: null as null,
  isFree: false,
  isStarter: false,
  isPro: false,
  isBusiness: false,
  isDatarooms: true,
  isDataroomsPlus: true,
  isDataroomsPremium: true,
  isDataroomsUnlimited: true,
  loading: false,
  error: undefined as unknown,
  mutate: async () => undefined,
};

export function usePlan(_opts: { withDiscount?: boolean } = {}) {
  return STATE;
}
