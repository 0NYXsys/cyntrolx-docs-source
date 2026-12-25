// CyntrolX Docs: self-hosted installs have no plans or billing, so there is
// nothing to upgrade to. The component keeps the call sites compiling and
// renders only the element it wraps.
import type { Dispatch, ReactNode, SetStateAction } from "react";

import { PlanEnum } from "@/cx/plan";

export { PlanEnum };

export function UpgradePlanModal({
  children,
}: {
  clickedPlan?: PlanEnum;
  trigger?: string;
  open?: boolean;
  setOpen?: Dispatch<SetStateAction<boolean>>;
  highlightItem?: string[];
  children?: ReactNode;
}) {
  return <>{children ?? null}</>;
}

export default UpgradePlanModal;
