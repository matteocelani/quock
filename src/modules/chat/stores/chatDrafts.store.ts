// What is written but not sent in each chat on the Mac, where people go back and forth between chats. The words also
// outlive a restart; the files only the run, since nothing but memory holds what was read of them.

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { mmkvStorage } from "@/lib/stores/mmkv-storage";
import { holdFiles, releaseFiles } from "@/modules/chat/lib/attachmentFiles";
import type { UiAttachment } from "@/modules/chat/types";

interface ChatDraftsState {
  texts: Readonly<Record<string, string>>;
  files: Readonly<Record<string, readonly UiAttachment[]>>;
  keep: (key: string, text: string, files: readonly UiAttachment[]) => void;
  forget: (key: string) => void;
  forgetAll: () => void;
}

const NEW_CHAT = "new:";

// An empty chat's row goes as soon as it is left, so all of an account's new chats share one draft.
export function newChatDraftKey(accountId: string | null): string {
  return `${NEW_CHAT}${accountId ?? ""}`;
}

export function isNewChatDraftKey(key: string): boolean {
  return key.startsWith(NEW_CHAT);
}

function holder(key: string): string {
  return `draft:${key}`;
}

function without<T>(record: Readonly<Record<string, T>>, key: string): Readonly<Record<string, T>> {
  return Object.fromEntries(Object.entries(record).filter(([name]) => name !== key));
}

export const useChatDraftsStore = create<ChatDraftsState>()(
  persist(
    (set, get) => ({
      texts: {},
      files: {},
      keep: (key, text, files): void => {
        if (text === "" && files.length === 0) {
          get().forget(key);
          return;
        }
        holdFiles(holder(key), files.map(({ uri }) => uri));
        set((s) => ({ texts: text === "" ? without(s.texts, key) : { ...s.texts, [key]: text }, files: { ...s.files, [key]: files } }));
      },
      forget: (key): void => {
        const { texts, files } = get();
        if (!(key in texts) && !(key in files)) return;
        releaseFiles(holder(key));
        set({ texts: without(texts, key), files: without(files, key) });
      },
      forgetAll: (): void => {
        const { texts, files } = get();
        if (Object.keys(texts).length === 0 && Object.keys(files).length === 0) return;
        Object.keys(files).forEach((key) => releaseFiles(holder(key)));
        set({ texts: {}, files: {} });
      },
    }),
    {
      name: "quock.drafts",
      storage: createJSONStorage(() => mmkvStorage),
      version: 1,
      partialize: ({ texts }) => ({ texts }),
    },
  ),
);
