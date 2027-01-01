// The line that stands where a reply will be until its first word: the model being read into memory, another chat ahead
// of this one, or plain thinking.

import React, { useEffect } from "react";
import { AccessibilityInfo } from "react-native";
import Brain from "lucide-react-native/icons/brain";
import { AnsweringDots } from "@/components/chat/AnsweringDots";
import { engineWaitLine } from "@/components/chat/replyCopy";
import { MacMeta } from "@/components/mac/thread/MacMeta";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { macThread } from "@/lib/design/tokens/components/macThread";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import type { ChatId } from "@/lib/types/ids";
import { useChats } from "@/modules/chat/hooks/useChats";
import { type OllamaWait, useOllamaWait } from "@/modules/chat/hooks/useOllamaWait";
import { formatModelName } from "@/modules/models/lib/formatModelName";

export function macWaitText(wait: OllamaWait, chatTitle: string | undefined): string {
  if (wait.kind === "queued") return engineWaitLine(chatTitle);
  const line = `Loading ${formatModelName(wait.model)}…`;
  return wait.isSlow ? `${line} Large models can take a few minutes.` : line;
}

function WaitText({ wait }: { wait: OllamaWait }): React.ReactElement {
  const chats = useChats().data;
  const title = wait.kind === "queued" ? chats?.find((chat) => chat.id === wait.chatId)?.title : undefined;
  const text = macWaitText(wait, title);
  const colors = useThemeColors();
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(text);
  }, [text]);
  return <MacMeta leading={<Spinner size={macThread.thinking.brain} color={colors.labelSecondary} />} text={text} isWrapping testID="reply-waiting" />;
}

// design: 20-conversation.mac.html#Mac · Conversation · loading model
export function MacWaitLine({ chatId }: { chatId: ChatId }): React.ReactElement {
  const colors = useThemeColors();
  const wait = useOllamaWait(chatId);
  if (wait !== null) return <WaitText wait={wait} />;
  return (
    <MacMeta
      leading={<Icon icon={Brain} size={macThread.thinking.brain} color={colors.signatureInk} />}
      text="Thinking"
      trailing={<AnsweringDots dot={macThread.thinking.dot} gap={macThread.thinking.dotGap} />}
      testID="reply-thinking"
    />
  );
}
