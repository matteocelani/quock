// The chat whose reply this one waits for: a downloaded model writes one reply at a time, whichever chat asked. Null
// when this chat's reply is the one being written, or does not need that engine.

import type { ChatId } from "@/lib/types/ids";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";

export function useEngineWait(chatId: ChatId | null): ChatId | null {
  return useStreamingStore((s) => {
    const first = s.engineTurns[0]?.chatId;
    if (first === undefined || first === chatId) return null;
    return s.engineTurns.some((turn) => turn.chatId === chatId) ? first : null;
  });
}
