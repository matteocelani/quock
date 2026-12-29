// What becomes of a turn that is on screen but never reached the model: it failed, or Stop came first.

import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { useDb } from "@/lib/contexts/DbContext";
import type { DbMessage } from "@/lib/db/types";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { sendFailedToast } from "@/lib/hooks/toastCatalog";
import { useToast } from "@/lib/hooks/useToast";
import type { ToastOptions } from "@/lib/stores/toast.store";
import type { ChatId, MessageId } from "@/lib/types/ids";
import type { UseChatData } from "@/modules/chat/hooks/useChat";
import { hasPendingRewrite } from "@/modules/chat/stores/chatBusy.store";
import { useComposerRestoreStore } from "@/modules/chat/stores/composerRestore.store";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";
import type { FailedSendRestore } from "@/modules/chat/types";

interface UnsentTurn {
  failPending: (
    assistantId: MessageId,
    err: unknown,
    restore?: FailedSendRestore,
    failure?: ToastOptions,
  ) => Promise<void>;
  settleStopped: (assistantId: MessageId, restore: FailedSendRestore) => Promise<void>;
}

export function useUnsentTurn(chatId: ChatId): UnsentTurn {
  const { messages } = useDb();
  const queryClient = useQueryClient();
  const toast = useToast();
  const patchMessages = useCallback(
    (patch: (rows: DbMessage[]) => DbMessage[]): void => {
      queryClient.setQueryData<UseChatData>(queryKeys.chat(chatId), (prev) =>
        prev === undefined ? prev : { ...prev, messages: patch(prev.messages) },
      );
    },
    [chatId, queryClient],
  );
  const removeTurn = useCallback(
    async (assistantId: MessageId, userId: MessageId): Promise<void> => {
      // Attachments, versions and extras go with the rows (ON DELETE CASCADE).
      await messages.delete(assistantId);
      await messages.delete(userId);
      patchMessages((rows) => rows.filter((m) => m.id !== assistantId && m.id !== userId));
    },
    [messages, patchMessages],
  );
  const settleReply = useCallback(
    async (assistantId: MessageId, outcome: Pick<DbMessage, "status" | "errorCode">): Promise<void> => {
      try {
        await messages.update(assistantId, outcome);
      } catch (err) {
        console.warn("useUnsentTurn: could not write how the turn ended:", err);
      }
      patchMessages((rows) => rows.map((m) => (m.id === assistantId ? { ...m, ...outcome } : m)));
    },
    [messages, patchMessages],
  );
  // A throw between the placeholder row and the stream leaves that row `pending` forever: the chat sits on the typing
  // dots with nothing to retry and no reason shown. Mark the turn failed instead, so the failure is visible and retryable.
  const failPending = useCallback(
    async (
      assistantId: MessageId,
      err: unknown,
      // A fresh send that fails before streaming passes it: the turn leaves the thread and its text goes back into
      // the composer, as the toast says. A rewrite of an existing turn keeps a failed reply to retry instead.
      restore?: FailedSendRestore,
      failure?: ToastOptions,
    ): Promise<void> => {
      console.warn("useUnsentTurn: failed before the stream started:", err);
      if (restore !== undefined) {
        try {
          await removeTurn(assistantId, restore.userId);
          useComposerRestoreStore.getState().set({ chatId, text: restore.text, attachments: restore.attachments });
          toast(sendFailedToast((): void => useComposerRestoreStore.getState().sendAgain(chatId)));
          return;
        } catch (deleteErr) {
          // Rows left on disk would read back as endless typing dots, so the turn falls through to a failed reply.
          console.warn("useUnsentTurn: could not take the failed turn back:", deleteErr);
        }
      }
      await settleReply(assistantId, { status: "error", errorCode: "unknown" });
      // The failed reply keeps its own Retry; the toast's Try Again runs the same rewrite once more.
      if (failure !== undefined) toast(failure);
    },
    [chatId, removeTurn, settleReply, toast],
  );
  // Stop before anything was sent: the message goes back into the field, as it was. If another turn has started here
  // since, the composer is not ours to write in, so the stopped one stays in the thread as interrupted.
  const settleStopped = useCallback(
    async (assistantId: MessageId, restore: FailedSendRestore): Promise<void> => {
      const isReplaced = useStreamingStore.getState().streamingChatIds.has(chatId) || hasPendingRewrite(chatId);
      try {
        if (!isReplaced) {
          await removeTurn(assistantId, restore.userId);
          useComposerRestoreStore.getState().set({ chatId, text: restore.text, attachments: restore.attachments });
          return;
        }
      } catch (err) {
        console.warn("useUnsentTurn: could not take the stopped turn back:", err);
      }
      await settleReply(assistantId, { status: "interrupted", errorCode: null });
    },
    [chatId, removeTurn, settleReply],
  );
  return { failPending, settleStopped };
}
