// The user message being edited in the composer: Edit on a bubble fills the field, and the bubble wears a ring until the edit is sent or stopped.

import { create } from "zustand";
import type { ChatId, MessageId } from "@/lib/types/ids";

export interface EditingMessage {
  chatId: ChatId;
  messageId: MessageId;
  content: string;
}

interface EditMessageState {
  editing: EditingMessage | null;
  startEdit: (message: EditingMessage) => void;
  stopEdit: () => void;
}

export const useEditMessageStore = create<EditMessageState>((set) => ({
  editing: null,
  startEdit: (message: EditingMessage): void => {
    set({ editing: message });
  },
  stopEdit: (): void => {
    set({ editing: null });
  },
}));
