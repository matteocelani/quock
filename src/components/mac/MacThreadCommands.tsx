// The menu bar's commands on the open thread: they act on its last reply and its last message. Draws nothing.

import * as Clipboard from "expo-clipboard";
import { useEffect } from "react";
import { registerMacCommands } from "@/components/mac/commandRegistry";
import { copyFailedToast } from "@/lib/hooks/toastCatalog";
import { useToast } from "@/lib/hooks/useToast";
import type { DbMessage } from "@/lib/db/types";
import type { MessageId } from "@/lib/types/ids";
import { lastReplyOf } from "@/modules/chat/lib/chatFacts";
import { useEditMessageStore } from "@/modules/chat/stores/editMessage.store";

export interface MacThreadCommandsProps {
  messages: readonly DbMessage[];
  onRetry: (id: MessageId) => void;
  onBranch: (id: MessageId) => void;
  onSelectVersion: (id: MessageId, index: number) => void;
}

export function MacThreadCommands({ messages, onRetry, onBranch, onSelectVersion }: MacThreadCommandsProps): null {
  const toast = useToast();
  const startEdit = useEditMessageStore((s) => s.startEdit);
  useEffect(() => {
    const reply = lastReplyOf(messages);
    const mine = messages.findLast((message) => message.role === "user");
    const copy = (text: string): void => {
      Clipboard.setStringAsync(text).catch((err: unknown) => {
        console.warn("MacThreadCommands: copy failed", err);
        toast(copyFailedToast((): void => copy(text)));
      });
    };
    return registerMacCommands((id) => {
      if (id === "editLast" && mine !== undefined) {
        startEdit({ chatId: mine.chatId, messageId: mine.id, content: mine.content });
        return true;
      }
      if (reply === undefined) return false;
      if (id === "retry") onRetry(reply.id);
      else if (id === "branch") onBranch(reply.id);
      else if (id === "copyLastReply") copy(reply.content);
      else if (id === "previousVersion") onSelectVersion(reply.id, reply.versionIndex - 1);
      else if (id === "nextVersion") onSelectVersion(reply.id, reply.versionIndex + 1);
      else return false;
      return true;
    });
  }, [messages, onBranch, onRetry, onSelectVersion, startEdit, toast]);
  return null;
}
