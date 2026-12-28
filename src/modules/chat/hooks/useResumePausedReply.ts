// An on-device reply that ended only because the person left the app goes on by itself once they are back.

import React from "react";
import { AppState } from "react-native";
import type { MessageId } from "@/lib/types/ids";

export interface PausedReply {
  id: MessageId;
  // Cut while still thinking, it has nothing to go on from and starts over.
  hasText: boolean;
}

export function useResumePausedReply(
  resume: (reply: PausedReply) => Promise<void>,
): (reply: PausedReply) => void {
  const pausedRef = React.useRef<PausedReply | null>(null);
  const resumeRef = React.useRef(resume);
  resumeRef.current = resume;
  const resumeIfActive = React.useCallback((): void => {
    const paused = pausedRef.current;
    if (paused === null || AppState.currentState !== "active") return;
    pausedRef.current = null;
    resumeRef.current(paused).catch((err: unknown) => {
      // Its Continue or Retry button is still there.
      console.warn("useResumePausedReply: a paused reply could not go on", err);
    });
  }, []);
  React.useEffect(() => {
    const subscription = AppState.addEventListener("change", resumeIfActive);
    return (): void => subscription.remove();
  }, [resumeIfActive]);
  return React.useCallback(
    (reply: PausedReply): void => {
      pausedRef.current = reply;
      resumeIfActive();
    },
    [resumeIfActive],
  );
}
