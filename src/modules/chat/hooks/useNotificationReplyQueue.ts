import { useCallback, useEffect, useRef, useState } from "react";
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

export interface QueuedReply extends NotificationReply {
  key: number;
}

// Two replies typed in a row for one chat go one after the other; other chats do not wait for them.
export function firstPerChat(queue: readonly QueuedReply[]): readonly QueuedReply[] {
  return queue.filter((reply, index) => queue.findIndex((r) => r.chatId === reply.chatId) === index);
}

interface NotificationReplyQueue {
  queue: readonly QueuedReply[];
  handleDone: (key: number) => void;
}

export function useNotificationReplyQueue(): NotificationReplyQueue {
  const [queue, setQueue] = useState<readonly QueuedReply[]>([]);
  const nextKeyRef = useRef<number>(0);
  // One claim on the background assertion while any reply is unsent, so a woken Quock is not suspended mid-send.
  const isHoldingRef = useRef<boolean>(false);
  useEffect(() => {
    const take = (): void => {
      // Claimed before asking: taking the replies ends the window native opened, and iOS must not suspend in between.
      holdBackgroundAssertion();
      void takeNotificationReplies().then((replies) => {
        if (replies.length === 0 || isHoldingRef.current)
          releaseBackgroundAssertion();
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
  return { queue, handleDone };
}
