// Rewritten for CyntrolX Docs (2026-11-14): links are always served from the
// install's own address (NEXT_PUBLIC_BASE_URL). Custom domains relied on a
// hosted domain registry and are not part of this build, so this section only
// shows where the link will live.
import { Dispatch, SetStateAction } from "react";

import { Domain, LinkType } from "@prisma/client";

import { Label } from "@/components/ui/label";

import { DEFAULT_LINK_TYPE } from ".";

function linkHost(): string {
  const base = process.env.NEXT_PUBLIC_BASE_URL;
  if (!base) return "this workspace";
  try {
    return new URL(base).host;
  } catch {
    return base;
  }
}

export default function DomainSection(_props: {
  data: DEFAULT_LINK_TYPE;
  setData: Dispatch<SetStateAction<DEFAULT_LINK_TYPE>>;
  domains?: Domain[];
  linkType: Omit<LinkType, "WORKFLOW_LINK">;
  editLink?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <Label>Link address</Label>
      <div className="flex h-10 items-center rounded-[5px] border border-input bg-muted/40 px-3 font-mono text-sm text-muted-foreground">
        <span className="truncate">{linkHost()}/view/…</span>
      </div>
      <p className="text-xs text-muted-foreground">
        The address is generated when you save. Share it as is.
      </p>
    </div>
  );
}
