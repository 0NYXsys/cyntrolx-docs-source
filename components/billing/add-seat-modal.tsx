// CyntrolX Docs: seats are not sold; team size is an operator setting
// (LIMIT_USERS_PER_TEAM). Renders only the element it wraps.
import type { Dispatch, ReactNode, SetStateAction } from "react";

export function AddSeatModal({
  children,
}: {
  open: boolean;
  setOpen: Dispatch<SetStateAction<boolean>>;
  children?: ReactNode;
}) {
  return <>{children ?? null}</>;
}
