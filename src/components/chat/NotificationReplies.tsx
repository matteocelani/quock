// Sends what was typed into Reply on an answer notification, without opening the chat: one sender per reply, mounted
// above the router until its answer lands, which then comes back as a notification of its own.

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import {
  addReplyListener,
  takeNotificationReplies,
  type NotificationReply,
} from "@/lib/notifications/answerNotification";
import {
  holdBackgroundAssertion,
  releaseBackgroundAssertion,
} from "@/modules/chat/lib/backgroundAssertion";
import { useChatComposerModes } from "@/modules/chat/hooks/useChatComposerModes";
import { useSendMessage } from "@/modules/chat/hooks/useSendMessage";
import { useChatModel } from "@/modules/models/hooks/useChatModel";

interface QueuedReply extends NotificationReply {
  key: number;
}

interface ReplySenderProps {
  reply: QueuedReply;
  onDone: (key: number) => void;
}

// Sends once the chat's own model and Search toggle are read, as if typed in its composer.
function ReplySender({ reply, onDone }: ReplySenderProps): null {
  const { send } = useSendMessage(reply.chatId);
  const { model, isResolved } = useChatModel(reply.chatId);
  const { webSearchEnabled, isLoaded } = useChatComposerModes(reply.chatId);
  const hasStartedRef = useRef<boolean>(false);
  useEffect(() => {
    if (hasStartedRef.current || !isResolved || !isLoaded || model === null) return;
    hasStartedRef.current = true;
    send({ text: reply.text, webSearch: webSearchEnabled })
      .catch((err: unknown) => {
        console.warn("[notifications] sending a banner reply failed:", err);
      })
      .finally(() => onDone(reply.key));
  }, [isLoaded, isResolved, model, onDone, reply.key, reply.text, send, webSearchEnabled]);
  return null;
}

export function NotificationReplies(): React.ReactElement {
  const [queue, setQueue] = useState<readonly QueuedReply[]>([]);
  const nextKeyRef = useRef<number>(0);
  // One claim on the background assertion while any reply is unsent, so a woken Quock is not suspended mid-send.
  const isHoldingRef = useRef<boolean>(false);
  useEffect(() => {
    const take = (): void => {
      // Claimed before asking: taking the replies ends the window native opened, and iOS must not suspend in between.
      holdBackgroundAssertion();
      void takeNotificationReplies().then((replies) => {
        if (replies.length === 0 || isHoldingRef.current) releaseBackgroundAssertion();
        if (replies.length === 0) return;
        isHoldingRef.current = true;
        const queued = replies.map((r) => {
          nextKeyRef.current += 1;
          return { ...r, key: nextKeyRef.current };
        });
        setQueue((current) => [...current, ...queued]);
      });
    };
    // A Reply that launched Quock, or one queued while JS was not running, is waiting already.
    take();
    const removeListener = addReplyListener(take);
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") take();
    });
    return () => {
      removeListener();
      appState.remove();
      if (isHoldingRef.current) {
        isHoldingRef.current = false;
        releaseBackgroundAssertion();
      }
    };
  }, []);
  useEffect(() => {
    if (queue.length > 0 || !isHoldingRef.current) return;
    isHoldingRef.current = false;
    releaseBackgroundAssertion();
  }, [queue.length]);
  const handleDone = useCallback((key: number): void => {
    setQueue((current) => current.filter((r) => r.key !== key));
  }, []);
  return (
    <>
      {queue.map((reply) => (
        <ReplySender key={reply.key} reply={reply} onDone={handleDone} />
      ))}
    </>
  );
}
