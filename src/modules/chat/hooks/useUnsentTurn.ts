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
import { useUpdateReplyUnread } from "@/modules/chat/hooks/useUpdateReplyUnread";
import { useComposerRestoreStore } from "@/modules/chat/stores/composerRestore.store";
import { wasEndedForAll } from "@/modules/chat/stores/streaming.store";
import type { FailedSendRestore } from "@/modules/chat/types";

interface UnsentTurn {
  failPending: (
    assistantId: MessageId,
    err: unknown,
    restore?: FailedSendRestore,
    failure?: ToastOptions,
  ) => Promise<void>;
  settleStopped: (
    controller: AbortController,
    assistantId: MessageId,
    restore?: FailedSendRestore,
  ) => Promise<void>;
}

// A draft lives in memory only, so a turn leaves the chat for the field just when that field is there to take it.
function hasComposer(chatId: ChatId): boolean {
  return useComposerRestoreStore.getState().sender?.chatId === chatId;
}

export function useUnsentTurn(chatId: ChatId): UnsentTurn {
  const { messages } = useDb();
  const queryClient = useQueryClient();
  const toast = useToast();
  const markReplyUnread = useUpdateReplyUnread();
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
      if (restore !== undefined && hasComposer(chatId)) {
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
      void markReplyUnread(chatId);
      // The failed reply keeps its own Retry; the toast's Try Again runs the same rewrite once more.
      if (failure !== undefined) toast(failure);
    },
    [chatId, markReplyUnread, removeTurn, settleReply, toast],
  );
  // Stop before anything was sent: the message goes back into the field, as it was. With nobody there to take it, it
  // stays in the chat as interrupted, as an edited message does.
  const settleStopped = useCallback(
    async (controller: AbortController, assistantId: MessageId, restore?: FailedSendRestore): Promise<void> => {
      try {
        if (restore !== undefined && hasComposer(chatId) && !wasEndedForAll(controller)) {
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
