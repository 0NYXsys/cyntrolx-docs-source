// CyntrolX Docs - view analytics on Postgres: event writes.
import { z } from "zod";

import { VIDEO_EVENT_TYPES } from "@/lib/constants";
import prisma from "@/lib/prisma";

const text = (fallback: string) =>
  z
    .string()
    .optional()
    .transform((v) => (v && v.trim() ? v.slice(0, 255) : fallback));

export const pageViewSchema = z.object({
  id: z.string(),
  linkId: z.string(),
  documentId: z.string(),
  viewId: z.string(),
  dataroomId: z.string().nullable().optional(),
  versionNumber: z.number().int().min(1).max(65535).optional().default(1),
  time: z.number().int(),
  duration: z.number().int().min(0),
  pageNumber: z.string(),
  country: text("Unknown"),
  city: text("Unknown"),
  region: text("Unknown"),
  browser: text("Unknown"),
  os: text("Unknown"),
  device: text("Desktop"),
  referer: text("(direct)"),
  bot: z.boolean().optional(),
});

export type PageViewInput = z.input<typeof pageViewSchema> &
  Record<string, unknown>;

/** Record time spent on one page. Replays of the same event id are ignored. */
export async function publishPageView(input: PageViewInput) {
  const e = pageViewSchema.parse(input);
  await prisma.pageViewEvent.createMany({
    data: [
      {
        id: e.id,
        linkId: e.linkId,
        documentId: e.documentId,
        viewId: e.viewId,
        dataroomId: e.dataroomId ?? null,
        versionNumber: e.versionNumber,
        time: BigInt(e.time),
        duration: e.duration,
        pageNumber: e.pageNumber,
        country: e.country,
        city: e.city,
        region: e.region,
        browser: e.browser,
        os: e.os,
        device: e.device,
        referer: e.referer,
        bot: e.bot ?? false,
      },
    ],
    skipDuplicates: true,
  });
  return { successful_rows: 1, quarantined_rows: 0 };
}

export const linkViewSchema = z.object({
  timestamp: z.string(),
  click_id: z.string(),
  view_id: z.string(),
  link_id: z.string(),
  document_id: z.string().nullable(),
  dataroom_id: z.string().nullable(),
  continent: text("Unknown"),
  country: text("Unknown"),
  city: text("Unknown"),
  region: text("Unknown"),
  device: text("Desktop"),
  browser: text("Unknown"),
  os: text("Unknown"),
  referer: text("(direct)"),
  bot: z.boolean().optional(),
});

export type LinkViewInput = z.input<typeof linkViewSchema> &
  Record<string, unknown>;

/** Record one visit to a link (who, from where, with what). No IP is stored. */
export async function recordLinkViewTB(input: LinkViewInput) {
  const e = linkViewSchema.parse(input);
  await prisma.linkViewEvent.createMany({
    data: [
      {
        id: e.click_id,
        timestamp: new Date(e.timestamp),
        viewId: e.view_id,
        linkId: e.link_id,
        documentId: e.document_id,
        dataroomId: e.dataroom_id,
        continent: e.continent,
        country: e.country,
        city: e.city,
        region: e.region,
        device: e.device,
        browser: e.browser,
        os: e.os,
        referer: e.referer,
        bot: e.bot ?? false,
      },
    ],
    skipDuplicates: true,
  });
  return { successful_rows: 1, quarantined_rows: 0 };
}

export const clickEventSchema = z.object({
  timestamp: z.string(),
  event_id: z.string(),
  session_id: z.string(),
  link_id: z.string(),
  document_id: z.string(),
  view_id: z.string(),
  page_number: z.string(),
  href: z.string().max(2048),
  version_number: z.number(),
  dataroom_id: z.string().nullable(),
});

/** Record a click on a hyperlink inside a document page. */
export async function recordClickEvent(input: z.input<typeof clickEventSchema>) {
  const e = clickEventSchema.parse(input);
  await prisma.linkClickEvent.createMany({
    data: [
      {
        id: e.event_id,
        timestamp: new Date(e.timestamp),
        sessionId: e.session_id,
        linkId: e.link_id,
        documentId: e.document_id,
        viewId: e.view_id,
        dataroomId: e.dataroom_id,
        pageNumber: e.page_number,
        versionNumber: e.version_number,
        href: e.href,
      },
    ],
    skipDuplicates: true,
  });
  return { successful_rows: 1, quarantined_rows: 0 };
}

export const videoViewSchema = z.object({
  timestamp: z.string(),
  id: z.string(),
  link_id: z.string(),
  document_id: z.string(),
  view_id: z.string(),
  dataroom_id: z.string().nullable(),
  version_number: z.number(),
  event_type: z.enum(VIDEO_EVENT_TYPES),
  start_time: z.number(),
  end_time: z.number().optional(),
  playback_rate: z.number(),
  volume: z.number(),
  is_muted: z.number(),
  is_focused: z.number(),
  is_fullscreen: z.number(),
});

export type VideoViewInput = z.input<typeof videoViewSchema> &
  Record<string, unknown>;

export async function recordVideoView(input: VideoViewInput) {
  const e = videoViewSchema.parse(input);
  await prisma.videoViewEvent.createMany({
    data: [
      {
        id: e.id,
        timestamp: new Date(e.timestamp),
        linkId: e.link_id,
        documentId: e.document_id,
        viewId: e.view_id,
        dataroomId: e.dataroom_id,
        versionNumber: e.version_number,
        eventType: e.event_type,
        startTime: e.start_time,
        endTime: e.end_time ?? 0,
        playbackRate: e.playback_rate,
        volume: e.volume,
        isMuted: e.is_muted,
        isFocused: e.is_focused,
        isFullscreen: e.is_fullscreen,
      },
    ],
    skipDuplicates: true,
  });
  return { successful_rows: 1, quarantined_rows: 0 };
}
