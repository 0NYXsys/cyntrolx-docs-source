// CyntrolX Docs (2026-11-14): default access for documents added to a data
// room. Upstream imports this module but did not publish it; this is a
// first-party implementation of the behaviour the data room settings describe.
//
// Links restricted to a viewer group or a permission group only show items
// that have an access-control row for that group. When documents are added,
// each group gets a row according to the room's strategy:
//   INHERIT_FROM_PARENT  copy the group's access to the containing folder; at
//                        the root, use the room's root-item default
//   HIDDEN_BY_DEFAULT    no row, so the item stays hidden for the group
//   ASK_EVERY_TIME       no row now; the uploader is asked in the UI, which
//                        calls the apply-permissions endpoint with a choice
import {
  DefaultPermissionStrategy,
  ItemType,
  RootItemAccess,
} from "@prisma/client";

import prisma from "@/lib/prisma";

export type AttachedDocument = { id: string; folderId: string | null };

export type Access = { canView: boolean; canDownload: boolean };

export function rootAccess(access: RootItemAccess): Access | null {
  switch (access) {
    case "VIEW_AND_DOWNLOAD":
      return { canView: true, canDownload: true };
    case "VIEW_ONLY":
      return { canView: true, canDownload: false };
    default:
      return null;
  }
}

/**
 * Access a group gets for one document. `folderAccess` is the group's row for
 * the containing folder, or undefined when the group has none.
 */
export function resolveDocumentAccess(input: {
  strategy: DefaultPermissionStrategy;
  rootItemAccess: RootItemAccess;
  folderId: string | null;
  folderAccess?: Access;
}): Access | null {
  if (input.strategy !== "INHERIT_FROM_PARENT") return null;
  if (!input.folderId) return rootAccess(input.rootItemAccess);
  if (!input.folderAccess?.canView) return null;
  return {
    canView: true,
    canDownload: Boolean(input.folderAccess.canDownload),
  };
}

export async function applyDataroomDocumentPermissionDefaults(input: {
  dataroomId: string;
  dataroomDocuments: AttachedDocument[];
  groupStrategy: DefaultPermissionStrategy;
  groupRootItemAccess: RootItemAccess;
  linkStrategy: DefaultPermissionStrategy;
  linkRootItemAccess: RootItemAccess;
}): Promise<{ viewerGroupRows: number; permissionGroupRows: number }> {
  const docs = input.dataroomDocuments;
  if (docs.length === 0) return { viewerGroupRows: 0, permissionGroupRows: 0 };

  const folderIds = [
    ...new Set(docs.map((d) => d.folderId).filter((f): f is string => !!f)),
  ];

  const [viewerGroups, permissionGroups] = await Promise.all([
    prisma.viewerGroup.findMany({
      where: { dataroomId: input.dataroomId },
      select: {
        id: true,
        accessControls: {
          where: { itemId: { in: folderIds } },
          select: { itemId: true, canView: true, canDownload: true },
        },
      },
    }),
    prisma.permissionGroup.findMany({
      where: { dataroomId: input.dataroomId },
      select: {
        id: true,
        accessControls: {
          where: { itemId: { in: folderIds } },
          select: { itemId: true, canView: true, canDownload: true },
        },
      },
    }),
  ]);

  const rowsFor = (
    groups: typeof viewerGroups,
    strategy: DefaultPermissionStrategy,
    rootItemAccess: RootItemAccess,
  ) => {
    const rows: {
      groupId: string;
      itemId: string;
      canView: boolean;
      canDownload: boolean;
    }[] = [];
    for (const group of groups) {
      const byFolder = new Map(group.accessControls.map((a) => [a.itemId, a]));
      for (const doc of docs) {
        const access = resolveDocumentAccess({
          strategy,
          rootItemAccess,
          folderId: doc.folderId,
          folderAccess: doc.folderId ? byFolder.get(doc.folderId) : undefined,
        });
        if (access) rows.push({ groupId: group.id, itemId: doc.id, ...access });
      }
    }
    return rows;
  };

  const viewerRows = rowsFor(
    viewerGroups,
    input.groupStrategy,
    input.groupRootItemAccess,
  );
  const permissionRows = rowsFor(
    permissionGroups,
    input.linkStrategy,
    input.linkRootItemAccess,
  );

  await prisma.$transaction([
    ...viewerRows.map((r) =>
      prisma.viewerGroupAccessControls.upsert({
        where: { groupId_itemId: { groupId: r.groupId, itemId: r.itemId } },
        create: { ...r, itemType: ItemType.DATAROOM_DOCUMENT },
        update: { canView: r.canView, canDownload: r.canDownload },
      }),
    ),
    ...permissionRows.map((r) =>
      prisma.permissionGroupAccessControls.upsert({
        where: { groupId_itemId: { groupId: r.groupId, itemId: r.itemId } },
        create: { ...r, itemType: ItemType.DATAROOM_DOCUMENT },
        update: { canView: r.canView, canDownload: r.canDownload },
      }),
    ),
  ]);

  return {
    viewerGroupRows: viewerRows.length,
    permissionGroupRows: permissionRows.length,
  };
}

/** Apply the room's stored defaults after documents were attached to it. */
export async function onDataroomDocumentsAttached(input: {
  dataroomId: string;
  dataroomDocuments: AttachedDocument[];
  schedule?: (promise: Promise<unknown>) => void;
}): Promise<void> {
  const work = (async () => {
    const room = await prisma.dataroom.findUnique({
      where: { id: input.dataroomId },
      select: {
        defaultPermissionStrategy: true,
        defaultGroupPermissionStrategy: true,
        defaultRootItemAccess: true,
        defaultGroupRootItemAccess: true,
      },
    });
    if (!room) return;
    await applyDataroomDocumentPermissionDefaults({
      dataroomId: input.dataroomId,
      dataroomDocuments: input.dataroomDocuments,
      groupStrategy: room.defaultGroupPermissionStrategy,
      groupRootItemAccess: room.defaultGroupRootItemAccess,
      linkStrategy: room.defaultPermissionStrategy,
      linkRootItemAccess: room.defaultRootItemAccess,
    });
  })();
  if (input.schedule) input.schedule(work);
  else await work;
}
