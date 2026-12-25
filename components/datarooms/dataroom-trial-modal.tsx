// CyntrolX Docs: there are no trials; every team can create data rooms.
// Renders only the element it wraps so existing call sites keep working.
import type { Dispatch, ReactNode, SetStateAction } from "react";

export function DataroomTrialModal({
  children,
}: {
  children?: ReactNode;
  openModal?: boolean;
  setOpenModal?: Dispatch<SetStateAction<boolean>>;
}) {
  return <>{children ?? null}</>;
}
