import { useEffect, useRef } from "react";
import { useChatComposerModes } from "@/modules/chat/hooks/useChatComposerModes";
import type { QueuedReply } from "@/modules/chat/hooks/useNotificationReplyQueue";
import { useSendMessage } from "@/modules/chat/hooks/useSendMessage";
import { useChatModel } from "@/modules/models/hooks/useChatModel";

// Sends once the chat's own model and Search toggle are read, as if typed in its composer.
export function useSendNotificationReply(
  reply: QueuedReply,
  onDone: (key: number) => void,
): void {
  const { send } = useSendMessage(reply.chatId);
  const { model, isResolved } = useChatModel(reply.chatId);
  const { webSearchEnabled, isLoaded } = useChatComposerModes(reply.chatId);
  const hasStartedRef = useRef<boolean>(false);
  useEffect(() => {
    if (hasStartedRef.current || !isResolved || !isLoaded || model === null)
      return;
    hasStartedRef.current = true;
    send({ text: reply.text, webSearch: webSearchEnabled })
      .catch((err: unknown) => {
        console.warn("[notifications] sending a banner reply failed:", err);
      })
      .finally(() => onDone(reply.key));
  }, [
    isLoaded,
    isResolved,
    model,
    onDone,
    reply.key,
    reply.text,
    send,
    webSearchEnabled,
  ]);
}
