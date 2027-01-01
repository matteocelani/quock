// Retry on an older reply and an edit of an older message rewrite the chat from that point, so they ask first.
// Anything that only has its own reply after it goes straight through.

import React from "react";
import type { DbMessage } from "@/lib/db/types";
import type { MessageId } from "@/lib/types/ids";
import type { RewriteOptions } from "@/modules/chat/hooks/useSendMessage";
import type { LaterTurnsKind } from "@/modules/chat/lib/laterTurnsCopy";
import { rewriteScope } from "@/modules/chat/lib/messageVersions";
import type { AddedFiles } from "@/modules/chat/types";

interface PendingChoice {
  kind: LaterTurnsKind;
  // The reply being retried, or the user turn being edited.
  messageId: MessageId;
  // The edited text; empty for a retry.
  content: string;
  // What was added to the edited turn.
  added?: AddedFiles | undefined;
}

export interface UseRewriteChoiceArgs {
  messages: readonly DbMessage[];
  runRetry: (assistantMessageId: MessageId, options?: RewriteOptions) => void;
  runEdit: (
    userMessageId: MessageId,
    content: string,
    added?: AddedFiles,
  ) => void;
  // Branches the chat at `upToMessageId`; `resumeContent` and `added` are what the new chat sends as soon as it opens.
  // False when the branch was refused.
  runBranch: (upToMessageId: MessageId, resumeContent: string | null, added?: AddedFiles) => boolean;
}

export interface UseRewriteChoiceResult {
  // Null while nothing is being asked.
  kind: LaterTurnsKind | null;
  requestRetry: (assistantMessageId: MessageId) => void;
  requestEdit: (userMessageId: MessageId, content: string, added?: AddedFiles) => void;
  confirmDeleteLater: () => void;
  // Whether the branch started.
  confirmBranch: () => boolean;
  cancel: () => void;
}

export function useRewriteChoice({
  messages,
  runRetry,
  runEdit,
  runBranch,
}: UseRewriteChoiceArgs): UseRewriteChoiceResult {
  const [pending, setPending] = React.useState<PendingChoice | null>(null);
  // Read when an action fires: a reply being written changes the turns at every step, and must not change the actions.
  const messagesRef = React.useRef<readonly DbMessage[]>(messages);
  messagesRef.current = messages;
  const requestRetry = React.useCallback(
    (assistantMessageId: MessageId): void => {
      if (rewriteScope(messagesRef.current, assistantMessageId) === "last") {
        runRetry(assistantMessageId);
        return;
      }
      setPending({ kind: "retry", messageId: assistantMessageId, content: "" });
    },
    [runRetry],
  );
  const requestEdit = React.useCallback(
    (userMessageId: MessageId, content: string, added?: AddedFiles): void => {
      if (rewriteScope(messagesRef.current, userMessageId) === "last") {
        runEdit(userMessageId, content, added);
        return;
      }
      setPending({ kind: "edit", messageId: userMessageId, content, added });
    },
    [runEdit],
  );
  const cancel = React.useCallback((): void => {
    setPending(null);
  }, []);
  const confirmDeleteLater = React.useCallback((): void => {
    if (pending === null) return;
    setPending(null);
    if (pending.kind === "retry") {
      runRetry(pending.messageId, { shouldDeleteLater: true });
    } else {
      runEdit(pending.messageId, pending.content, pending.added);
    }
  }, [pending, runEdit, runRetry]);
  const confirmBranch = React.useCallback((): boolean => {
    if (pending === null) return false;
    setPending(null);
    if (pending.kind === "edit") {
      // The branch holds the chat up to the edited turn; the new chat then sends the edit in place of it.
      return runBranch(pending.messageId, pending.content, pending.added);
    }
    // The branch holds the chat up to the prompt being re-asked, and the new chat answers it afresh.
    const turns = messagesRef.current;
    const index = turns.findIndex((m) => m.id === pending.messageId);
    const prompt = index > 0 ? turns[index - 1] : undefined;
    if (prompt === undefined || prompt.role !== "user") return false;
    return runBranch(prompt.id, prompt.content);
  }, [pending, runBranch]);
  return {
    kind: pending?.kind ?? null,
    requestRetry,
    requestEdit,
    confirmDeleteLater,
    confirmBranch,
    cancel,
  };
}
