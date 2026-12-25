-- CyntrolX Docs (2026-11-14): OIDC tenant mapping for teams, a self-hosted
-- default plan, and first-party view analytics tables.
-- AlterTable
ALTER TABLE "Team" ADD COLUMN     "oidcTenant" TEXT,
ALTER COLUMN "plan" SET DEFAULT 'datarooms-unlimited';

-- CreateTable
CREATE TABLE "cx_page_view_events" (
    "id" TEXT NOT NULL,
    "linkId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "viewId" TEXT NOT NULL,
    "dataroomId" TEXT,
    "versionNumber" INTEGER NOT NULL DEFAULT 1,
    "time" BIGINT NOT NULL,
    "duration" INTEGER NOT NULL,
    "pageNumber" TEXT NOT NULL,
    "country" TEXT NOT NULL DEFAULT 'Unknown',
    "city" TEXT NOT NULL DEFAULT 'Unknown',
    "region" TEXT NOT NULL DEFAULT 'Unknown',
    "browser" TEXT NOT NULL DEFAULT 'Unknown',
    "os" TEXT NOT NULL DEFAULT 'Unknown',
    "device" TEXT NOT NULL DEFAULT 'Desktop',
    "referer" TEXT NOT NULL DEFAULT '(direct)',
    "bot" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "cx_page_view_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cx_link_view_events" (
    "id" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "viewId" TEXT NOT NULL,
    "linkId" TEXT NOT NULL,
    "documentId" TEXT,
    "dataroomId" TEXT,
    "continent" TEXT NOT NULL DEFAULT 'Unknown',
    "country" TEXT NOT NULL DEFAULT 'Unknown',
    "region" TEXT NOT NULL DEFAULT 'Unknown',
    "city" TEXT NOT NULL DEFAULT 'Unknown',
    "browser" TEXT NOT NULL DEFAULT 'Unknown',
    "os" TEXT NOT NULL DEFAULT 'Unknown',
    "device" TEXT NOT NULL DEFAULT 'Desktop',
    "referer" TEXT NOT NULL DEFAULT '(direct)',
    "bot" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "cx_link_view_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cx_link_click_events" (
    "id" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sessionId" TEXT NOT NULL,
    "linkId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "viewId" TEXT NOT NULL,
    "dataroomId" TEXT,
    "pageNumber" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL DEFAULT 1,
    "href" TEXT NOT NULL,

    CONSTRAINT "cx_link_click_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cx_video_view_events" (
    "id" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "linkId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "viewId" TEXT NOT NULL,
    "dataroomId" TEXT,
    "versionNumber" INTEGER NOT NULL DEFAULT 1,
    "eventType" TEXT NOT NULL,
    "startTime" DOUBLE PRECISION NOT NULL,
    "endTime" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "playbackRate" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "volume" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "isMuted" INTEGER NOT NULL DEFAULT 0,
    "isFocused" INTEGER NOT NULL DEFAULT 1,
    "isFullscreen" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "cx_video_view_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cx_page_view_events_documentId_time_idx" ON "cx_page_view_events"("documentId", "time");

-- CreateIndex
CREATE INDEX "cx_page_view_events_viewId_idx" ON "cx_page_view_events"("viewId");

-- CreateIndex
CREATE INDEX "cx_page_view_events_linkId_documentId_idx" ON "cx_page_view_events"("linkId", "documentId");

-- CreateIndex
CREATE INDEX "cx_page_view_events_dataroomId_time_idx" ON "cx_page_view_events"("dataroomId", "time");

-- CreateIndex
CREATE INDEX "cx_link_view_events_viewId_idx" ON "cx_link_view_events"("viewId");

-- CreateIndex
CREATE INDEX "cx_link_view_events_documentId_timestamp_idx" ON "cx_link_view_events"("documentId", "timestamp");

-- CreateIndex
CREATE INDEX "cx_link_view_events_linkId_timestamp_idx" ON "cx_link_view_events"("linkId", "timestamp");

-- CreateIndex
CREATE INDEX "cx_link_click_events_documentId_viewId_idx" ON "cx_link_click_events"("documentId", "viewId");

-- CreateIndex
CREATE INDEX "cx_video_view_events_documentId_viewId_idx" ON "cx_video_view_events"("documentId", "viewId");

-- CreateIndex
CREATE UNIQUE INDEX "Team_oidcTenant_key" ON "Team"("oidcTenant");

