import { useCallback, useEffect, useState } from "react";
import { loadQuestState, saveQuestState, type QuestState, type TrackId } from "@shared/questLog";

/** Track colors come from the existing chart palette, so light and dark mode both work. */
export const TRACK_COLOR_VAR: Record<TrackId, string> = { promazo: "--chart-3", school: "--chart-4", personal: "--chart-5" };
export const trackColor = (track: TrackId, alpha?: number) =>
  alpha == null ? `hsl(var(${TRACK_COLOR_VAR[track]}))` : `hsl(var(${TRACK_COLOR_VAR[track]}) / ${alpha})`;

function browserStore(): Storage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

/**
 * Quest Log state for one user, kept only in this browser's localStorage.
 * School and Personal never leave the device; nothing is sent to the server.
 */
export function useQuestState(userId: number | undefined) {
  const [state, setState] = useState<QuestState>(() => loadQuestState(browserStore(), userId ?? -1));
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    if (userId != null) setState(loadQuestState(browserStore(), userId));
  }, [userId]);

  const update = useCallback((change: (current: QuestState) => QuestState) => {
    setState(current => {
      const next = change(current);
      if (next !== current && userId != null) setSaveFailed(!saveQuestState(browserStore(), userId, next));
      return next;
    });
  }, [userId]);

  return { state, update, saveFailed };
}
