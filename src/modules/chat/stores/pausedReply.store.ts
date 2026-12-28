// On-device replies that ended only because the person left the app, waiting for their chat to be on screen again.

import { create } from "zustand";
import type { ChatId, MessageId } from "@/lib/types/ids";

export interface PausedReply {
  id: MessageId;
  // Cut while still thinking, it has nothing to go on from and starts over.
  hasText: boolean;
}

interface PausedReplyState {
  byChat: ReadonlyMap<ChatId, PausedReply>;
  set: (chatId: ChatId, reply: PausedReply) => void;
  // Reads and clears, so a reply resumes once.
  take: (chatId: ChatId) => PausedReply | null;
}

export const usePausedReplyStore = create<PausedReplyState>((set, get) => ({
  byChat: new Map<ChatId, PausedReply>(),
  set: (chatId, reply): void => set((s) => ({ byChat: new Map(s.byChat).set(chatId, reply) })),
  take: (chatId): PausedReply | null => {
    const reply = get().byChat.get(chatId) ?? null;
    if (reply !== null) {
      set((s) => ({ byChat: new Map([...s.byChat].filter(([id]) => id !== chatId)) }));
    }
    return reply;
  },
}));
