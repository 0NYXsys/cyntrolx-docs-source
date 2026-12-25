// Modified for CyntrolX Docs (2026-11-14): PDF pages are rendered by the local
// job worker. Office and Keynote conversion (an upstream enterprise service)
// and video transcoding are not included: those files are shared as
// downloads, and videos play from the original file. No outbound webhooks.
import { validateExternalDocumentUrl } from "@/lib/api/documents/validate-external-url";
import { DocumentData } from "@/lib/documents/create-document";
import { getFeatureFlags } from "@/lib/featureFlags";
import prisma from "@/lib/prisma";
import { convertPdfToImageRoute } from "@/lib/trigger/pdf-to-image-route";
import { getExtension } from "@/lib/utils";
import { isMarkdownFile } from "@/lib/utils/get-content-type";
import { conversionQueueName } from "@/lib/utils/trigger-utils";

type ProcessDocumentParams = {
  documentData: DocumentData;
  teamId: string;
  teamPlan: string;
  userId?: string;
  folderPathName?: string;
  folderId?: string | null;
  createLink?: boolean;
  isExternalUpload?: boolean;
};

export const processDocument = async ({
  documentData,
  teamId,
  teamPlan,
  userId,
  folderPathName,
  folderId,
  createLink = false,
  isExternalUpload = false,
}: ProcessDocumentParams) => {
  const {
    name,
    key,
    storageType,
    contentType,
    supportedFileType,
    fileSize,
    numPages,
  } = documentData;

  // Get passed type property or alternatively, the file extension and save it as the type
  const type = supportedFileType || getExtension(name);

  if (type === "html") {
    const featureFlags = await getFeatureFlags({ teamId });
    if (!featureFlags.htmlDocuments) {
      throw new Error("HTML documents are not enabled for this team.");
    }
  }

  // For notion/link documents, validate the external URL (Notion page must be
  // public; link URLs must be well-formed and not blocked). No-op otherwise.
  await validateExternalDocumentUrl({ type, key, teamId });

  // `folderId` (resolved by callers like the public v1 API) wins over the
  // path-based lookup; the path lookup remains for the dashboard upload flow
  // which still passes `folderPathName` referring to a pre-existing folder.
  const folder = folderId
    ? { id: folderId }
    : folderPathName
      ? await prisma.folder.findUnique({
          where: {
            teamId_path: {
              teamId,
              path: "/" + folderPathName,
            },
          },
          select: { id: true },
        })
      : null;

  const isDownloadOnlyByExtension =
    /\.(log|err|prj|jgw|tif|tiff|ecw|bak|xlsb|sav|shp|shx|dbf|sbn|sbx|qix|cpg)$/i.test(
      name,
    );

  const isMarkdown = isMarkdownFile({ name, contentType });

  // Office documents, presentations and Keynote files have no converter in
  // this build, so they are offered as downloads instead of rendered pages.
  const needsOfficeConversion = type === "docs" || type === "slides";

  // determine if the document is download only
  const isDownloadOnly =
    type === "zip" ||
    type === "map" ||
    type === "email" ||
    type === "other" ||
    contentType === "text/tab-separated-values" ||
    type === "cad" ||
    isMarkdown ||
    needsOfficeConversion ||
    isDownloadOnlyByExtension;

  // Save data to the database
  const document = await prisma.document.create({
    data: {
      name: name,
      numPages: numPages,
      file: key,
      originalFile: key,
      contentType: contentType,
      type: type,
      storageType,
      ownerId: userId,
      teamId: teamId,
      // CyntrolX Docs: no Office Online viewer (see cx/settings.ts).
      advancedExcelEnabled: false,
      downloadOnly: isDownloadOnly,
      ...(createLink && {
        links: {
          create: {
            teamId,
            ownerId: userId,
          },
        },
      }),
      versions: {
        create: {
          file: key,
          originalFile: key,
          contentType: contentType,
          type: type,
          storageType,
          numPages: numPages,
          isPrimary: true,
          versionNumber: 1,
          fileSize: fileSize,
        },
      },
      folderId: folder?.id ?? null,
      isExternalUpload,
    },
    include: {
      links: true,
      versions: true,
    },
  });

  // skip triggering convert-pdf-to-image job for "notion" / "excel" documents
  if (type === "pdf") {
    await convertPdfToImageRoute.trigger(
      {
        documentId: document.id,
        documentVersionId: document.versions[0].id,
        teamId,
      },
      {
        idempotencyKey: `${teamId}-${document.versions[0].id}`,
        tags: [
          `team_${teamId}`,
          `document_${document.id}`,
          `version:${document.versions[0].id}`,
        ],
        queue: conversionQueueName(teamPlan),
        concurrencyKey: teamId,
      },
    );
  }

  return document;
};
