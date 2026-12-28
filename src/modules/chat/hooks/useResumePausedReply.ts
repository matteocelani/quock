// A paused on-device reply goes on by itself once the person is back in the app and its chat is on screen.

import React from "react";
import { AppState } from "react-native";
import type { ChatId } from "@/lib/types/ids";
import { usePausedReplyStore, type PausedReply } from "@/modules/chat/stores/pausedReply.store";

// `canResume` is false while the chat is busy or its model is not known: the reply then waits instead of being used up.
export function useResumePausedReply(
  chatId: ChatId,
  canResume: boolean,
  resume: (reply: PausedReply) => void,
): void {
  const paused = usePausedReplyStore((s) => s.byChat.get(chatId));
  const take = usePausedReplyStore((s) => s.take);
  const resumeRef = React.useRef(resume);
  resumeRef.current = resume;
  React.useEffect(() => {
    if (paused === undefined || !canResume) return;
    const resumeIfActive = (): void => {
      if (AppState.currentState !== "active") return;
      const reply = take(chatId);
      if (reply !== null) resumeRef.current(reply);
    };
    resumeIfActive();
    const subscription = AppState.addEventListener("change", resumeIfActive);
    return (): void => subscription.remove();
  }, [canResume, chatId, paused, take]);
}
