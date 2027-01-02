// The composer's files as an edit on its way sees them: taken out of the tray when it is sent, and put back when it fails,
// whichever composer shows that draft by then.

import type { ChatId, MessageId } from "@/lib/types/ids";
import { useChatDraftsStore } from "@/modules/chat/stores/chatDrafts.store";
import { useComposerRestoreStore } from "@/modules/chat/stores/composerRestore.store";
import type { AddedFiles, UiAttachment } from "@/modules/chat/types";

type Sender = NonNullable<ReturnType<typeof useComposerRestoreStore.getState>["sender"]>;

function shownComposer(chatId: ChatId, draftKey: string | undefined): Sender | null {
  const { sender } = useComposerRestoreStore.getState();
  if (sender === null) return null;
  return sender.chatId === chatId || (draftKey !== undefined && sender.draftKey === draftKey) ? sender : null;
}

// A send that failed after its chat was left: its draft returns, to the field if a composer shows it by now, and ahead of
// what was written since. False when nothing keeps it.
export function putBack(chatId: ChatId, draftKey: string | undefined, text: string, files: readonly UiAttachment[], editedId?: MessageId): boolean {
  const shown = shownComposer(chatId, draftKey);
  if (shown !== null) {
    useComposerRestoreStore.getState().set({ chatId: shown.chatId, text, attachments: files, ...(editedId !== undefined ? { editedId } : {}) });
    return true;
  }
  if (draftKey === undefined) return false;
  const { texts, files: kept, keep } = useChatDraftsStore.getState();
  const joined = [text, texts[draftKey] ?? ""].filter((part) => part !== "").join("\n");
  keep(draftKey, joined, [...files, ...(kept[draftKey] ?? [])]);
  return true;
}

function takeBack(chatId: ChatId, draftKey: string | undefined, ids: ReadonlySet<string>): UiAttachment[] {
  const shown = shownComposer(chatId, draftKey);
  if (shown !== null) return shown.take(ids);
  if (draftKey === undefined) return [];
  const { texts, files, keep } = useChatDraftsStore.getState();
  const kept = files[draftKey] ?? [];
  const taken = kept.filter(({ id }) => ids.has(id));
  if (taken.length > 0) keep(draftKey, texts[draftKey] ?? "", kept.filter(({ id }) => !ids.has(id)));
  return taken;
}

// `isInTray` is false for the files of a branch just opened, which come from the chat it was made in.
export function addedFiles(chatId: ChatId, draftKey: string | undefined, files: readonly UiAttachment[], isInTray = true): AddedFiles {
  const ids = new Set(files.map(({ id }) => id));
  // Files no composer and no draft holds: they wait here for Try Again.
  let waiting = isInTray ? null : files;
  return {
    take: (): readonly UiAttachment[] => {
      const taken = waiting ?? takeBack(chatId, draftKey, ids);
      waiting = null;
      return taken;
    },
    giveBack: (left, editedId): void => {
      if (left.length > 0 && !putBack(chatId, draftKey, "", left, editedId)) waiting = left;
    },
  };
}
