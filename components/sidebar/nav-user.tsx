"use client";

// Rewritten for CyntrolX Docs (2026-11-14): account menu with theme, account
// settings, support contact (NEXT_PUBLIC_SUPPORT_EMAIL), the source link and
// sign-out. Sign-out also ends the session at the identity provider when the
// provider publishes an end-session endpoint (see /api/auth/federated-logout).
import Link from "next/link";

import {
  ChevronsUpDown,
  CircleUserRound,
  CodeIcon,
  LogOut,
  MailIcon,
} from "lucide-react";
import { signOut, useSession } from "next-auth/react";

import { markSignedOut, usableSessionStorage } from "@/cx/auth/auto-sign-in";
import { sourceUrl, supportEmail } from "@/cx/brand";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";

import { ModeToggle } from "../theme-toggle";

export async function signOutEverywhere() {
  // End the local session first, then let the server send the browser to the
  // identity provider's logout endpoint if it has one. The marker keeps /login
  // on the form when the browser returns, even if the provider drops the
  // logout state.
  markSignedOut(usableSessionStorage());
  await signOut({ redirect: false });
  window.location.href = "/api/auth/federated-logout";
}

function Identity({
  name,
  email,
  image,
}: {
  name?: string | null;
  email?: string | null;
  image?: string | null;
}) {
  return (
    <>
      <Avatar className="h-8 w-8 rounded-[7px]">
        <AvatarImage src={image || ""} alt={name || ""} />
        <AvatarFallback className="rounded-[7px] bg-primary/15 text-primary">
          {(name || email || "?").charAt(0).toUpperCase()}
        </AvatarFallback>
      </Avatar>
      <div className="grid flex-1 text-left text-sm leading-tight">
        <span className="truncate font-medium">{name || ""}</span>
        <span className="truncate text-xs text-muted-foreground">
          {email || ""}
        </span>
      </div>
    </>
  );
}

export function NavUser() {
  const { data: session } = useSession();
  const { isMobile } = useSidebar();
  const support = supportEmail();
  const user = session?.user;

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              <Identity name={user?.name} email={user?.email} image={user?.image} />
              <ChevronsUpDown className="ml-auto size-4" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-[--radix-dropdown-menu-trigger-width] min-w-56 rounded-[7px]"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuLabel className="p-0 font-normal">
              <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                <Identity
                  name={user?.name}
                  email={user?.email}
                  image={user?.image}
                />
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <ModeToggle />
            <DropdownMenuGroup>
              <Link href="/account/general">
                <DropdownMenuItem>
                  <CircleUserRound />
                  Account settings
                </DropdownMenuItem>
              </Link>
              {support ? (
                <a href={`mailto:${support}`}>
                  <DropdownMenuItem>
                    <MailIcon />
                    Contact support
                  </DropdownMenuItem>
                </a>
              ) : null}
              <a href={sourceUrl()} target="_blank" rel="noopener noreferrer">
                <DropdownMenuItem>
                  <CodeIcon />
                  Source code
                </DropdownMenuItem>
              </a>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => void signOutEverywhere()}>
              <LogOut />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
