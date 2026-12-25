// Modified for CyntrolX Docs (2026-11-14): AI agents are an upstream
// enterprise feature and are not part of this build; the hook always reports
// them as unavailable so the related controls stay hidden.
export function useTeamAI() {
  return {
    isAIFeatureEnabled: false,
    isAIEnabled: false,
    isAdmin: false,
    canManageAI: false,
    canUseAI: false,
    vectorStoreId: null as string | null,
    isLoading: false,
    mutateAISettings: async () => undefined,
  };
}
