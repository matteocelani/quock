// Text a failed send hands back to the composer: the turn leaves the thread and its words return to the field.
// Volatile: it only bridges the send pipeline and the composer of the same chat.

import { create } from "zustand";
import type { ChatId } from "@/lib/types/ids";

export interface ComposerRestore {
  chatId: ChatId;
  text: string;
}

interface ComposerRestoreState {
  pending: ComposerRestore | null;
  set: (restore: ComposerRestore) => void;
  // Hands the text over exactly once, and only to the chat it was taken from.
  take: (chatId: ChatId) => string | null;
}

export const useComposerRestoreStore = create<ComposerRestoreState>((set, get) => ({
  pending: null,
  set: (restore): void => {
    set({ pending: restore });
  },
  take: (chatId): string | null => {
    const { pending } = get();
    if (pending === null || pending.chatId !== chatId) return null;
    set({ pending: null });
    return pending.text;
  },
}));
