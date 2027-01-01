// Live status lines under a streaming reply (design .q-status): a signature-ink glyph and one quiet sentence.

import React, { useEffect } from "react";
import { AccessibilityInfo, View } from "react-native";
import Globe from "lucide-react-native/icons/globe";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { Text } from "@/components/ui/Text";
import { engineWaitLine, toolStatusLine } from "@/components/chat/replyCopy";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, iconSize } from "@/lib/design/tokens";
import { macThread } from "@/lib/design/tokens/components/macThread";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import type { ChatId } from "@/lib/types/ids";
import { useChats } from "@/modules/chat/hooks/useChats";
import type { ToolActivity } from "@/modules/chat/stores/streaming.store";
import { formatModelName } from "@/modules/models/lib/formatModelName";

export interface SearchingIndicatorProps {
  activity: ToolActivity;
}

// Mid-stream tool status stacked beneath any reasoning/answer while a web tool runs (it never replaces them).
// design: 20-conversation.html#Conversation · opening a page
export function SearchingIndicator({
  activity,
}: SearchingIndicatorProps): React.ReactElement {
  const colors = useThemeColors();
  const line = toolStatusLine(activity.name, activity.query);
  return (
    <HStack align="start" style={{ gap: componentLayout.replyStatus.gap }}>
      <View className={IS_MAC_BUILD ? undefined : "pt-0.5"}>
        <Icon icon={Globe} size={IS_MAC_BUILD ? macThread.glyph : "md"} stroke={IS_MAC_BUILD ? "bold" : "medium"} color={colors.signatureInk} />
      </View>
      <Text variant={IS_MAC_BUILD ? "callout" : "subhead"} tone="muted" className="flex-1">
        {line.label}{" "}
        <Text tone={IS_MAC_BUILD ? "muted" : "default"}>{line.target}</Text>
      </Text>
    </HStack>
  );
}

interface WaitLineProps {
  text: string;
  testID: string;
}

// An indeterminate ring and what it waits for, no invented progress.
function WaitLine({ text, testID }: WaitLineProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <HStack
      align="center"
      style={{ gap: componentLayout.replyStatus.gap }}
      testID={testID}
    >
      <Spinner size={iconSize.lg} color={colors.signatureInk} />
      <Text variant="subhead" tone="muted" className="flex-1">
        {text}
      </Text>
    </HStack>
  );
}

export interface PreparingIndicatorProps {
  model: string;
}

// An on-device model loading its weights before the first token.
// design: 20-conversation.html#Conversation · loading model
export function PreparingIndicator({
  model,
}: PreparingIndicatorProps): React.ReactElement {
  return (
    <WaitLine
      text={`Preparing ${formatModelName(model)} for first use…`}
      testID="reply-preparing"
    />
  );
}

export interface EngineWaitIndicatorProps {
  // The chat whose reply the on-device model is writing first.
  chatId: ChatId;
}

// The person left a chat whose local reply goes on, and asked here: this reply starts when that one ends.
export function EngineWaitIndicator({
  chatId,
}: EngineWaitIndicatorProps): React.ReactElement {
  const title = useChats().data?.find((chat) => chat.id === chatId)?.title;
  const text = engineWaitLine(title);
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(text);
  }, [text]);
  return <WaitLine text={text} testID="reply-waiting" />;
}
