// What a freshly made branch has to send once it opens ("Retry in a Branch", "Send in a Branch"). Volatile: it only
// bridges the one navigation between the chat the branch was made in and the branch itself.

import { create } from "zustand";
import type { ChatId } from "@/lib/types/ids";
import type { UiAttachment } from "@/modules/chat/types";

export interface BranchResume {
  chatId: ChatId;
  // The user turn to send again in the branch: the retried prompt, or the edited text.
  content: string;
  // What was added to the turn while it was edited.
  attachments?: readonly UiAttachment[];
}

interface BranchResumeState {
  pending: BranchResume | null;
  set: (resume: BranchResume) => void;
  // Hands the resume over exactly once, and only to the chat it was made for.
  take: (chatId: ChatId) => BranchResume | null;
}

export const useBranchResumeStore = create<BranchResumeState>((set, get) => ({
  pending: null,
  set: (resume): void => {
    set({ pending: resume });
  },
  take: (chatId): BranchResume | null => {
    const { pending } = get();
    if (pending === null || pending.chatId !== chatId) return null;
    set({ pending: null });
    return pending;
  },
}));
