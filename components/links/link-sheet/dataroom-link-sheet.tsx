"use client";

// Rewritten for CyntrolX Docs (2026-11-14): data room links use the standard
// link sheet. Access to a room is all items, or the items granted to a viewer
// group (audience "group"). Per-link file-by-file permission editing was an
// upstream enterprise feature and is not part of this build.
import { Dispatch, SetStateAction } from "react";

import { LinkType } from "@prisma/client";

import { LinkWithViews } from "@/lib/types";

import LinkSheet, { DEFAULT_LINK_TYPE } from ".";

/** Per-item permissions (item id -> view/download), kept for API shape. */
export type ItemPermission = Record<
  string,
  { view: boolean; download: boolean; itemType?: string }
>;

export function DataroomLinkSheet(props: {
  isOpen: boolean;
  setIsOpen: Dispatch<SetStateAction<boolean>> | ((open: boolean) => void);
  linkType: Omit<LinkType, "WORKFLOW_LINK"> | string;
  currentLink?: DEFAULT_LINK_TYPE;
  existingLinks?: LinkWithViews[];
  linkTargetId?: string;
  initialView?: string;
  [key: string]: unknown;
}) {
  return (
    <LinkSheet
      isOpen={props.isOpen}
      setIsOpen={props.setIsOpen as Dispatch<SetStateAction<boolean>>}
      linkType={"DATAROOM_LINK"}
      currentLink={props.currentLink}
      existingLinks={props.existingLinks}
      linkTargetId={props.linkTargetId}
    />
  );
}
