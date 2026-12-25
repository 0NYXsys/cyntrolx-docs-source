"use client";

import Link from "next/link";
import { useRouter } from "next/router";

import * as React from "react";
import { useEffect, useState } from "react";

// Modified for CyntrolX Docs (2026-11-14): navigation limited to the features
// this build ships; no plan gates, upsell banners or third-party integrations.
import { TeamContextType, initialState, useTeam } from "@/context/team-context";
import {
  CogIcon,
  ContactIcon,
  FolderIcon,
  HouseIcon,
  Loader,
  ServerIcon,
} from "lucide-react";

import { useSelfMembership } from "@/lib/hooks/use-self-membership";
import useDataroomsSimple from "@/lib/swr/use-datarooms-simple";
import useLimits from "@/lib/swr/use-limits";
import { nFormatter } from "@/lib/utils";

import { NavMain } from "@/components/sidebar/nav-main";
import { TeamSwitcher } from "@/components/sidebar/team-switcher";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

import { SourceLink } from "../shared/source-link";
import { Progress } from "../ui/progress";

export function AppSidebarContent() {
  const router = useRouter();
  const { currentTeam, teams, setCurrentTeam, isLoading }: TeamContextType =
    useTeam() || initialState;
  const { limits } = useLimits();
  const linksLimit = limits?.links;
  const documentsLimit = limits?.documents;

  // Dataroom-scoped members only ever see their assigned datarooms.
  const { isDataroomMember } = useSelfMembership();

  // Fetch datarooms for the current team (simple mode - no filters or extra data)
  // For scoped members the API already restricts this to their assigned rooms.
  const { datarooms } = useDataroomsSimple();

  // Prepare datarooms items for sidebar (limit to first 5, sorted by most recent)
  const dataroomItems =
    datarooms && datarooms.length > 0
      ? datarooms.slice(0, 5).map((dataroom) => ({
          title: dataroom.internalName || dataroom.name,
          url: `/datarooms/${dataroom.id}/documents`,
          current:
            router.pathname.includes("/datarooms/[id]") &&
            String(router.query.id) === String(dataroom.id),
        }))
      : undefined;

  const settingsItems = [
    {
      title: "General",
      url: "/settings/general",
      current: router.pathname.includes("settings/general"),
    },
    {
      title: "Team",
      url: "/settings/people",
      current: router.pathname.includes("settings/people"),
    },
    {
      title: "Notifications",
      url: "/settings/notifications",
      current: router.pathname.includes("settings/notifications"),
    },
    {
      title: "Link presets",
      url: "/settings/presets",
      current: router.pathname.includes("settings/presets"),
    },
    {
      title: "Agreements",
      url: "/settings/agreements",
      current: router.pathname.includes("settings/agreements"),
    },
    {
      title: "Tags",
      url: "/settings/tags",
      current: router.pathname.includes("settings/tags"),
    },
  ];

  let filteredNavMain = [
    {
      title: "Dashboard",
      url: "/dashboard",
      icon: HouseIcon,
      current: router.pathname.includes("dashboard"),
    },
    {
      title: "Documents",
      url: "/documents",
      icon: FolderIcon,
      current:
        router.pathname.includes("documents") &&
        !router.pathname.includes("datarooms"),
    },
    {
      title: "Data rooms",
      url: "/datarooms",
      icon: ServerIcon,
      current: router.pathname === "/datarooms",
      isActive: router.pathname.includes("datarooms"),
      items: dataroomItems,
    },
    {
      title: "Visitors",
      url: "/visitors",
      icon: ContactIcon,
      current: router.pathname.includes("visitors"),
    },
    {
      title: "Settings",
      url: "/settings/general",
      icon: CogIcon,
      isActive:
        router.pathname.includes("settings") &&
        !router.pathname.includes("datarooms") &&
        !router.pathname.includes("documents"),
      items: settingsItems,
    },
  ];

  // Dataroom-scoped members get a single Datarooms section listing only their
  // assigned rooms. Dashboard, All Documents, Visitors, Workflows, Branding and
  // Settings are hidden — they have no access to those areas.
  if (isDataroomMember) {
    const scopedDataroomItems =
      datarooms && datarooms.length > 0
        ? datarooms.map((dataroom) => ({
            title: dataroom.internalName || dataroom.name,
            url: `/datarooms/${dataroom.id}/documents`,
            current:
              router.pathname.includes("/datarooms/[id]") &&
              String(router.query.id) === String(dataroom.id),
          }))
        : undefined;

    filteredNavMain = [
      {
        title: "Data Rooms",
        url: "/datarooms",
        icon: ServerIcon,
        current: router.pathname === "/datarooms",
        isActive: router.pathname.includes("datarooms"),
        items: scopedDataroomItems,
      },
    ] as typeof filteredNavMain;
  }

  return (
    <>
      <SidebarHeader className="gap-y-0 pt-0">
        {isLoading ? (
          <div className="flex items-center gap-2 text-sm">
            <Loader className="h-5 w-5 animate-spin" /> Loading teams...
          </div>
        ) : (
          <TeamSwitcher
            currentTeam={currentTeam}
            teams={teams}
            setCurrentTeam={setCurrentTeam}
          />
        )}
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={filteredNavMain} />
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu className="group-data-[collapsible=icon]:hidden">
          <SidebarMenuItem>
            <div>

              <div className="mb-2">
                {linksLimit ? (
                  <UsageProgress
                    title="Links"
                    unit="links"
                    usage={limits?.usage?.links}
                    usageLimit={linksLimit}
                  />
                ) : null}
                {documentsLimit ? (
                  <UsageProgress
                    title="Documents"
                    unit="documents"
                    usage={limits?.usage?.documents}
                    usageLimit={documentsLimit}
                  />
                ) : null}
                {linksLimit || documentsLimit ? (
                  <p className="mt-2 px-2 text-xs text-muted-foreground">
                    Limits are set by your administrator.
                  </p>
                ) : null}
              </div>
              <SourceLink className="px-2 pb-1" />
            </div>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </>
  );
}

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  return (
    <Sidebar
      className="bg-sidebar"
      sidebarClassName="bg-sidebar"
      side="left"
      variant="inset"
      collapsible="icon"
      {...props}
    >
      <AppSidebarContent />
    </Sidebar>
  );
}

function UsageProgress(data: {
  title: string;
  unit: string;
  usage?: number;
  usageLimit?: number;
}) {
  let { title, unit, usage, usageLimit } = data;
  let usagePercentage = 0;
  if (usage !== undefined && usageLimit !== undefined) {
    usagePercentage = (usage / usageLimit) * 100;
  }

  return (
    <div className="p-2">
      <div className="mt-1 flex flex-col space-y-1">
        {usage !== undefined && usageLimit !== undefined ? (
          <p className="text-xs text-foreground">
            <span>{nFormatter(usage)}</span> / {nFormatter(usageLimit)} {unit}
          </p>
        ) : (
          <div className="h-5 w-32 animate-pulse rounded-md bg-muted" />
        )}
        <Progress value={usagePercentage} className="h-1 bg-muted" max={100} />
      </div>
    </div>
  );
}
