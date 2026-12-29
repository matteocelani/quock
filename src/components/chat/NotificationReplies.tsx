// Sends what was typed into Reply on an answer notification, without opening the chat: one sender per reply, mounted
// above the router until its answer lands, which then comes back as a notification of its own.

import React from "react";
import {
  firstPerChat,
  useNotificationReplyQueue,
  type QueuedReply,
} from "@/modules/chat/hooks/useNotificationReplyQueue";
import { useSendNotificationReply } from "@/modules/chat/hooks/useSendNotificationReply";

interface ReplySenderProps {
  reply: QueuedReply;
  onDone: (key: number) => void;
}

function ReplySender({ reply, onDone }: ReplySenderProps): null {
  useSendNotificationReply(reply, onDone);
  return null;
}

export function NotificationReplies(): React.ReactElement {
  const { queue, handleDone } = useNotificationReplyQueue();
  return (
    <>
      {firstPerChat(queue).map((reply) => (
        <ReplySender key={reply.key} reply={reply} onDone={handleDone} />
      ))}
    </>
  );
}
