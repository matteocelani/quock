// What a failed send hands back to the composer: the turn leaves the thread and its words and files return to the field.
// Volatile: it only bridges the send pipeline and the composer of the same chat.

import { create } from "zustand";
import type { ChatId, MessageId } from "@/lib/types/ids";
import type { UiAttachment } from "@/modules/chat/types";

export interface ComposerRestore {
  chatId: ChatId;
  text: string;
  attachments?: readonly UiAttachment[];
  // The message whose failed edit had the files: they return to that edit while it is open, else to the draft.
  editedId?: MessageId;
}

interface ComposerSender {
  chatId: ChatId;
  // On the Mac, the draft it shows: every new chat shares one, whatever its id.
  draftKey?: string | undefined;
  send: () => void;
  // Takes these files out of its tray, those that are still in it.
  take: (ids: ReadonlySet<string>) => UiAttachment[];
}

interface ComposerRestoreState {
  pending: ComposerRestore | null;
  // The mounted composer's send, so the toast's Try Again sends what is in the field now, edits included.
  sender: ComposerSender | null;
  set: (restore: ComposerRestore) => void;
  // Hands the restore over exactly once, and only to the chat it was taken from.
  take: (chatId: ChatId) => ComposerRestore | null;
  registerSender: (sender: ComposerSender) => () => void;
  sendAgain: (chatId: ChatId, draftKey?: string) => void;
}

export const useComposerRestoreStore = create<ComposerRestoreState>((set, get) => ({
  pending: null,
  sender: null,
  set: (restore): void => {
    set({ pending: restore });
  },
  take: (chatId): ComposerRestore | null => {
    const { pending } = get();
    if (pending === null || pending.chatId !== chatId) return null;
    set({ pending: null });
    return pending;
  },
  registerSender: (sender): (() => void) => {
    set({ sender });
    return (): void => {
      if (get().sender === sender) set({ sender: null });
    };
  },
  sendAgain: (chatId, draftKey): void => {
    const { sender } = get();
    // Left the chat since: its text waits in that composer, so nothing is sent behind the person's back.
    if (sender === null) return;
    if (sender.chatId !== chatId && (draftKey === undefined || sender.draftKey !== draftKey)) return;
    sender.send();
  },
}));
