// CyntrolX Docs: no plans to sell. Renders only the element it wraps.
import type { Dispatch, ReactNode, SetStateAction } from "react";

export function UnlimitedPlanModal({
  children,
}: {
  period?: "monthly" | "yearly";
  currency?: string;
  open?: boolean;
  setOpen?: Dispatch<SetStateAction<boolean>>;
  children?: ReactNode;
}) {
  return <>{children ?? null}</>;
}
