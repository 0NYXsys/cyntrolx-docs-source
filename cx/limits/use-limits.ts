import useSWR from "swr";

import { useTeam } from "@/context/team-context";
import { fetcher } from "@/lib/utils";

import type { TeamLimits } from "./index";

export type LimitProps = TeamLimits;

export function useLimits() {
  const teamId = useTeam()?.currentTeam?.id;
  const { data, error } = useSWR<TeamLimits | null>(
    teamId ? `/api/teams/${teamId}/limits` : null,
    fetcher,
    { dedupingInterval: 30000 },
  );

  const withinCap = (used: number | undefined, cap: number | null | undefined) =>
    cap === null || cap === undefined ? true : (used ?? 0) < cap;

  return {
    limits: data,
    canAddDocuments: withinCap(data?.usage?.documents, data?.documents),
    canAddLinks: withinCap(data?.usage?.links, data?.links),
    canAddUsers: withinCap(data?.usage?.users, data?.users),
    showUpgradePlanModal: false,
    error,
    loading: !data && !error,
  };
}
