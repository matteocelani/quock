// Puts back what was left unsent in a chat when its composer opens, and keeps it up to date from then on.

import { type Dispatch, type SetStateAction, useEffect, useRef } from "react";
import { isNewChatDraftKey, newChatDraftKey, useChatDraftsStore } from "@/modules/chat/stores/chatDrafts.store";
import type { UiAttachment } from "@/modules/chat/types";

export interface KeptDraftArgs {
  // Absent until the chat has loaded, and wherever drafts are not kept.
  draftKey: string | undefined;
  text: string;
  setText: Dispatch<SetStateAction<string>>;
  attachments: readonly UiAttachment[];
  onAttach: (file: UiAttachment, isReturning?: boolean) => boolean;
  onClearAttachments: () => void;
  // The field holds a sent message then, not the draft.
  isEditing: boolean;
}

export function useKeptDraft({ draftKey, text, setText, attachments, onAttach, onClearAttachments, isEditing }: KeptDraftArgs): void {
  const latestRef = useRef<{ text: string; attachments: readonly UiAttachment[] }>({ text, attachments });
  latestRef.current = { text, attachments };
  const shownKeyRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (draftKey === undefined || shownKeyRef.current === draftKey) return;
    const previous = shownKeyRef.current;
    shownKeyRef.current = draftKey;
    const drafts = useChatDraftsStore.getState();
    // The first message of a new chat was sent: what the field still holds goes with the chat it became.
    if (previous !== undefined && !(isNewChatDraftKey(previous) && isNewChatDraftKey(draftKey))) {
      drafts.forget(previous);
      return;
    }
    const kept = drafts.texts[draftKey] ?? "";
    const files = drafts.files[draftKey] ?? [];
    if (previous === undefined || previous === newChatDraftKey(null)) {
      // Written before the chat had loaded, or before a first sign-in: it goes after what was left here.
      const written = latestRef.current;
      const joined = [kept, written.text].filter((part) => part !== "").join("\n");
      if (joined !== kept || written.attachments.length > 0) {
        drafts.keep(draftKey, joined, [...files, ...written.attachments]);
      }
      if (previous !== undefined) drafts.forget(previous);
      setText(joined);
    } else {
      // Another account: its own draft takes the field, and the one left behind waits for its account.
      onClearAttachments();
      setText(kept);
    }
    files.forEach((file) => onAttach(file, true));
  }, [draftKey, onAttach, onClearAttachments, setText]);
  // The first pass only learns what it starts from, or the field of a chat just opened would overwrite its draft.
  const seenRef = useRef<{ text: string; attachments: readonly UiAttachment[] } | null>(null);
  useEffect(() => {
    if (draftKey === undefined || isEditing) return;
    const seen = seenRef.current;
    seenRef.current = { text, attachments };
    if (seen === null || (seen.text === text && seen.attachments === attachments)) return;
    useChatDraftsStore.getState().keep(draftKey, text, attachments);
  }, [attachments, draftKey, isEditing, text]);
}
