import { useEffect, useRef } from "react";
import { useChatComposerModes } from "@/modules/chat/hooks/useChatComposerModes";
import { useIsStreaming } from "@/modules/chat/hooks/useIsStreaming";
import type { QueuedReply } from "@/modules/chat/hooks/useNotificationReplyQueue";
import { useSendMessage } from "@/modules/chat/hooks/useSendMessage";
import { canStartTurn } from "@/modules/chat/hooks/useTurn";
import { useHasPendingRewrite } from "@/modules/chat/stores/chatBusy.store";
import { useChatModel } from "@/modules/models/hooks/useChatModel";

// Sends once the chat's own model and Search toggle are read, as if typed in its composer. A reply the chat is still
// writing is waited for: two turns at once would write over each other.
export function useSendNotificationReply(
  reply: QueuedReply,
  onDone: (key: number) => void,
): void {
  const { send } = useSendMessage(reply.chatId);
  const { model, isResolved } = useChatModel(reply.chatId);
  const { webSearchEnabled, isLoaded } = useChatComposerModes(reply.chatId, model?.name);
  const isStreaming = useIsStreaming(reply.chatId);
  const isStarting = useHasPendingRewrite(reply.chatId);
  const isBusy = isStreaming || isStarting;
  const hasStartedRef = useRef<boolean>(false);
  useEffect(() => {
    if (hasStartedRef.current || isBusy || !isResolved || !isLoaded || model === null)
      return;
    // Read again at the last moment: a refused send would lose the text. The change that made it busy runs this again.
    if (!canStartTurn(reply.chatId)) return;
    hasStartedRef.current = true;
    send({ text: reply.text, webSearch: webSearchEnabled })
      .catch((err: unknown) => {
        console.warn("[notifications] sending a banner reply failed:", err);
      })
      .finally(() => onDone(reply.key));
  }, [
    isBusy,
    isLoaded,
    isResolved,
    model,
    onDone,
    reply.chatId,
    reply.key,
    reply.text,
    send,
    webSearchEnabled,
  ]);
}
