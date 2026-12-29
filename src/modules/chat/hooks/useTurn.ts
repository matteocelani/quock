// Holds a chat for one turn, from the tap to its end, and refuses any other turn meanwhile, whoever asks for it: two
// at once would write over each other's rows.

import { useCallback } from "react";
import type { ChatId } from "@/lib/types/ids";
import { useChatBusyStore } from "@/modules/chat/stores/chatBusy.store";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";

export interface Turn {
  controller: AbortController;
  // The rows are on screen: the chat counts as streaming and Stop shows.
  open: () => void;
  // The model is about to be asked: from here on an edit may abort this turn and replace it.
  handOver: () => void;
}
type RunTurn = (turn: (turn: Turn) => Promise<void>) => Promise<void>;

// A Continue's own mark does not count: it is set by the caller that then asks for this very turn.
export function canStartTurn(chatId: ChatId): boolean {
  const { start, fork } = useChatBusyStore.getState();
  return !start.has(chatId) && !fork.has(chatId) && !useStreamingStore.getState().streamingChatIds.has(chatId);
}

export function useTurn(chatId: ChatId): RunTurn {
  return useCallback(
    async (run): Promise<void> => {
      if (!canStartTurn(chatId)) throw new Error("The chat is busy with another turn");
      const busy = useChatBusyStore.getState();
      const { registerTurn, startStream, endStream } = useStreamingStore.getState();
      const controller = new AbortController();
      let isStarting = true;
      // Only once: after it the mark may already be the next turn's.
      const handOver = (): void => {
        if (isStarting) busy.end("start", chatId);
        isStarting = false;
      };
      busy.begin("start", chatId);
      registerTurn(chatId, controller);
      try {
        await run({
          controller,
          open: () => {
            if (!controller.signal.aborted) startStream(chatId, controller);
          },
          handOver,
        });
      } finally {
        endStream(chatId, controller);
        handOver();
      }
    },
    [chatId],
  );
}
