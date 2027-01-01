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
  onAttach: (file: UiAttachment) => boolean;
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
    if (previous === undefined) {
      if (kept !== "") setText((current) => (current === "" ? kept : current));
    } else if (previous === newChatDraftKey(null)) {
      // A first sign-in: what was being written is the new account's from now on, after what that account had left.
      const written = latestRef.current;
      const joined = [kept, written.text].filter((part) => part !== "").join("\n");
      drafts.keep(draftKey, joined, [...files, ...written.attachments]);
      drafts.forget(previous);
      setText(joined);
    } else {
      // Another account: its own draft takes the field, and the one left behind waits for its account.
      onClearAttachments();
      setText(kept);
    }
    files.forEach(onAttach);
  }, [draftKey, onAttach, onClearAttachments, setText]);
  // The first pass only learns what it starts from, or the empty field of a chat just opened would erase its draft.
  const seenRef = useRef<{ text: string; attachments: readonly UiAttachment[] } | null>(null);
  useEffect(() => {
    if (draftKey === undefined || isEditing) return;
    const seen = seenRef.current;
    seenRef.current = { text, attachments };
    if (seen === null ? text === "" && attachments.length === 0 : (seen.text === text && seen.attachments === attachments)) return;
    useChatDraftsStore.getState().keep(draftKey, text, attachments);
  }, [attachments, draftKey, isEditing, text]);
}
