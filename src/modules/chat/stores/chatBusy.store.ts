// Chats where a turn or a Continue is starting, or a branch is being copied: no other turn may start there until it settles. App
// wide, as the stream is, so every send path and every window on that chat reads the same answer.

import { create } from "zustand";
import type { ChatId } from "@/lib/types/ids";

export type PendingRewrite = "start" | "continue" | "fork";

interface ChatBusyState {
  // A turn from its tap until the model is asked, a stopped one until it is settled; its rows are not to be touched.
  start: ReadonlySet<ChatId>;
  continue: ReadonlySet<ChatId>;
  fork: ReadonlySet<ChatId>;
  begin: (kind: PendingRewrite, chatId: ChatId) => void;
  end: (kind: PendingRewrite, chatId: ChatId) => void;
}

export const useChatBusyStore = create<ChatBusyState>((set) => ({
  start: new Set<ChatId>(),
  continue: new Set<ChatId>(),
  fork: new Set<ChatId>(),
  begin: (kind, chatId): void => {
    set((s) => ({ [kind]: new Set(s[kind]).add(chatId) }));
  },
  end: (kind, chatId): void => {
    set((s) => {
      const next = new Set(s[kind]);
      next.delete(chatId);
      return { [kind]: next };
    });
  },
}));

// For a component that waits: true while any of them holds the chat.
export function useHasPendingRewrite(chatId: ChatId): boolean {
  return useChatBusyStore((s) => s.start.has(chatId) || s.continue.has(chatId) || s.fork.has(chatId));
}

// Read when an action fires, not from a render: a tap a frame after Continue must already see it.
export function hasPendingRewrite(chatId: ChatId): boolean {
  const s = useChatBusyStore.getState();
  return s.start.has(chatId) || s.continue.has(chatId) || s.fork.has(chatId);
}
