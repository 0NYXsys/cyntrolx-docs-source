// CyntrolX Docs - team limits.
// Limits are operator policy, not billing. Each is read from the environment
// and is unlimited (null) when unset.
import prisma from "@/lib/prisma";

export type FileSizeLimits = {
  video?: number;
  document?: number;
  image?: number;
  excel?: number;
  maxFiles?: number;
  maxPages?: number;
};

export type TeamLimits = {
  users: number | null;
  links: number | null;
  documents: number | null;
  domains: number | null;
  datarooms: number | null;
  customDomainOnPro: boolean;
  customDomainInDataroom: boolean;
  advancedLinkControlsOnPro: boolean;
  watermarkOnBusiness: boolean;
  agreementOnBusiness: boolean;
  conversationsInDataroom: boolean;
  dataroomUpload: boolean;
  linkCustomFields: number | null;
  fileSizeLimits: FileSizeLimits;
  usage: { documents: number; links: number; users: number };
};

function intFromEnv(name: string): number | null {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return null;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function configuredLimits(): Omit<TeamLimits, "usage"> {
  const fileSizeLimits: FileSizeLimits = {};
  const pairs: [keyof FileSizeLimits, string][] = [
    ["video", "LIMIT_VIDEO_MB"],
    ["document", "LIMIT_DOCUMENT_MB"],
    ["image", "LIMIT_IMAGE_MB"],
    ["excel", "LIMIT_SPREADSHEET_MB"],
    ["maxFiles", "LIMIT_FILES_PER_UPLOAD"],
    ["maxPages", "LIMIT_PAGES_PER_DOCUMENT"],
  ];
  for (const [key, env] of pairs) {
    const v = intFromEnv(env);
    if (v !== null) fileSizeLimits[key] = v;
  }

  return {
    users: intFromEnv("LIMIT_USERS_PER_TEAM"),
    links: intFromEnv("LIMIT_LINKS_PER_TEAM"),
    documents: intFromEnv("LIMIT_DOCUMENTS_PER_TEAM"),
    domains: intFromEnv("LIMIT_DOMAINS_PER_TEAM"),
    datarooms: intFromEnv("LIMIT_DATAROOMS_PER_TEAM"),
    customDomainOnPro: true,
    customDomainInDataroom: true,
    advancedLinkControlsOnPro: true,
    watermarkOnBusiness: true,
    agreementOnBusiness: true,
    conversationsInDataroom: false,
    dataroomUpload: false,
    linkCustomFields: null,
    fileSizeLimits,
  };
}

export async function getLimits({
  teamId,
}: {
  teamId: string;
  userId?: string;
}): Promise<TeamLimits> {
  const [documents, links, users] = await Promise.all([
    prisma.document.count({ where: { teamId } }),
    prisma.link.count({ where: { teamId, deletedAt: null } }),
    prisma.userTeam.count({ where: { teamId } }),
  ]);
  return { ...configuredLimits(), usage: { documents, links, users } };
}
