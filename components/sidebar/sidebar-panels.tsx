"use client";

import Link from "next/link";
import { useRouter } from "next/router";

import { useEffect, useState } from "react";

import { PauseCircleIcon } from "lucide-react";
import { motion } from "motion/react";

import { usePlan } from "@/lib/swr/use-billing";

import { ProductMark, ProductWordmark } from "@/components/shared/product-wordmark";
import { NavUser } from "@/components/sidebar/nav-user";
import { SidebarFooter, SidebarHeader } from "@/components/ui/sidebar";
import { BadgeTooltip } from "@/components/ui/tooltip";

import { AppSidebarContent } from "./app-sidebar";
import { DataroomSidebarContent } from "./dataroom-sidebar";

let lastKnownIsDataroom: boolean | null = null;

function SidebarBrandHeader() {
  // CyntrolX Docs: product mark and wordmark; no plan badges.
  return (
    <SidebarHeader className="gap-y-0 pb-4">
      <Link
        href="/dashboard"
        aria-label="Dashboard"
        className="hidden w-full justify-center pt-1 text-primary group-data-[collapsible=icon]:inline-flex dark:text-white"
      >
        <ProductMark size={22} />
      </Link>
      <Link
        href="/dashboard"
        aria-label="Dashboard"
        className="ml-2 flex items-center pt-1 group-data-[collapsible=icon]:hidden"
      >
        <ProductWordmark markSize={22} />
      </Link>
    </SidebarHeader>
  );
}

export function SidebarPanels() {
  const router = useRouter();
  const isDataroom = router.pathname.startsWith("/datarooms/[id]");

  const [animDirection] = useState<"enter" | "leave" | null>(() => {
    if (lastKnownIsDataroom === null) return null;
    if (isDataroom && !lastKnownIsDataroom) return "enter";
    if (!isDataroom && lastKnownIsDataroom) return "leave";
    return null;
  });

  useEffect(() => {
    lastKnownIsDataroom = isDataroom;
  }, [isDataroom]);

  const [animating, setAnimating] = useState(animDirection !== null);

  if (animDirection) {
    return (
      <div className="flex h-full flex-col">
        <SidebarBrandHeader />
        <div
          className={`flex min-h-0 flex-1 flex-col ${animating ? "overflow-hidden" : ""}`}
        >
          <motion.div
            initial={{
              x: animDirection === "enter" ? "100%" : "-100%",
              opacity: 0,
            }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            onAnimationComplete={() => setAnimating(false)}
            className="flex min-h-0 flex-1 flex-col"
          >
            {isDataroom ? <DataroomSidebarContent /> : <AppSidebarContent />}
          </motion.div>
        </div>
        <SidebarFooter>
          <NavUser />
        </SidebarFooter>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <SidebarBrandHeader />
      {isDataroom ? <DataroomSidebarContent /> : <AppSidebarContent />}
      <SidebarFooter>
        <NavUser />
      </SidebarFooter>
    </div>
  );
}
