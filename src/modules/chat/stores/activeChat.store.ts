// The chat on screen right now, so a reply that finishes elsewhere can tell it is unseen. Volatile: it is only true while the screen is mounted.

import { create } from "zustand";
import type { ChatId } from "@/lib/types/ids";

interface ActiveChatState {
  chatId: ChatId | null;
  setActiveChat: (chatId: ChatId | null) => void;
}

export const useActiveChatStore = create<ActiveChatState>((set) => ({
  chatId: null,
  setActiveChat: (chatId): void => set({ chatId }),
}));
