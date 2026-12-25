"use client";

import useSWR from "swr";

import { parseStatus } from "@/lib/utils/trigger-status";

// Modified for CyntrolX Docs (2026-11-14): polls the local job-progress
// endpoint instead of subscribing to a hosted realtime service.

type RunStatus =
  | "QUEUED"
  | "DELAYED"
  | "EXECUTING"
  | "WAITING"
  | "COMPLETED"
  | "FAILED"
  | "CRASHED"
  | "CANCELED"
  | "SYSTEM_FAILURE";

type ProgressRun = {
  id: string;
  status: RunStatus;
  metadata?: Record<string, unknown>;
};

interface IDocumentProgressStatus {
  state: RunStatus;
  progress: number;
  text: string;
}

const ACTIVE: RunStatus[] = ["QUEUED", "DELAYED", "EXECUTING", "WAITING"];
const FAILED: RunStatus[] = ["FAILED", "CRASHED", "CANCELED", "SYSTEM_FAILURE"];

export function useDocumentProgressStatus(
  _documentVersionId: string,
  publicAccessToken: string | undefined,
) {
  const { data, error } = useSWR<{ runs: ProgressRun[] }>(
    publicAccessToken
      ? `/api/jobs/progress?token=${encodeURIComponent(publicAccessToken)}`
      : null,
    (url: string) =>
      fetch(url).then((r) => {
        if (!r.ok) throw new Error(`Progress request failed: ${r.status}`);
        return r.json();
      }),
    {
      refreshInterval: (latest) => {
        const list = latest?.runs ?? [];
        if (list.length === 0) return 1500;
        return list.some((r) => ACTIVE.includes(r.status)) ? 1500 : 0;
      },
      revalidateOnFocus: false,
    },
  );

  const runs = data?.runs ?? [];
  const status: IDocumentProgressStatus = {
    state: "QUEUED",
    progress: 0,
    text: "Initializing...",
  };

  if (runs.length === 0) return { status, error, run: undefined };

  const pick = runs.find((r) => ACTIVE.includes(r.status)) ??
    runs.find((r) => FAILED.includes(r.status));

  if (pick) {
    status.state = pick.status;
    if (pick.metadata) {
      const { progress, text } = parseStatus(pick.metadata as any);
      status.progress = progress;
      status.text = text;
    }
    return { status, error, run: pick };
  }

  status.state = "COMPLETED";
  status.progress = 100;
  status.text = "Processing complete";
  return { status, error, run: runs[0] };
}
