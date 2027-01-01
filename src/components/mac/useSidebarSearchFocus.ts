// The sidebar's search field as a place the keyboard can go: asked for by Search Chats, or reached with Tab.

import { useCallback, useEffect, useRef, type RefObject } from "react";
import { useTabStop } from "@/components/mac/useTabStop";
import type { TextFieldHandle } from "@/components/ui/TextField";
import { useShellStore } from "@/lib/stores/shell.store";

export function useSidebarSearchFocus(): RefObject<TextFieldHandle | null> {
  const field = useRef<TextFieldHandle>(null);
  const signal = useShellStore((s) => s.chatSearchFocusSignal);
  const answer = useShellStore((s) => s.answerChatSearch);
  const focus = useCallback((): void => field.current?.focus(), []);
  useEffect(() => {
    if (signal === 0) return;
    focus();
    // Left standing, it would take the keyboard from the composer each time a hidden sidebar comes back.
    answer();
  }, [answer, focus, signal]);
  useTabStop("chatSearch", focus);
  return field;
}
