// Holds a chat for one turn, from the tap to its end, so nothing else starts in it meanwhile. Until the rows are on
// screen the chat only counts as busy; `openStream` then hands over to the streaming store, and Stop works from there.

import { useCallback } from "react";
import type { ChatId } from "@/lib/types/ids";
import { useChatBusyStore } from "@/modules/chat/stores/chatBusy.store";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";

export type OpenStream = () => AbortController;
type RunTurn = (turn: (openStream: OpenStream) => Promise<void>) => Promise<void>;

export function useTurn(chatId: ChatId): RunTurn {
  return useCallback(
    async (turn): Promise<void> => {
      const busy = useChatBusyStore.getState();
      const { startStream, endStream } = useStreamingStore.getState();
      const controller = new AbortController();
      let isOpen = false;
      busy.begin("start", chatId);
      try {
        await turn(() => {
          isOpen = true;
          startStream(chatId, controller);
          busy.end("start", chatId);
          return controller;
        });
      } finally {
        // Once open, the mark is gone from here and may already be the next turn's.
        if (isOpen) endStream(chatId, controller);
        else busy.end("start", chatId);
      }
    },
    [chatId],
  );
}
