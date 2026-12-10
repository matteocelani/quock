// Live status lines under a streaming reply (design .q-status): a signature-ink glyph and one quiet sentence.

import React from "react";
import { View } from "react-native";
import Globe from "lucide-react-native/icons/globe";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { Text } from "@/components/ui/Text";
import { toolStatusLine } from "@/components/chat/replyCopy";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, iconSize } from "@/lib/design/tokens";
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
      <View className="pt-0.5">
        <Icon icon={Globe} size="md" stroke="medium" color={colors.signatureInk} />
      </View>
      <Text variant="subhead" tone="muted" className="flex-1">
        {line.label}{" "}
        <Text tone="default">{line.target}</Text>
      </Text>
    </HStack>
  );
}

export interface PreparingIndicatorProps {
  model: string;
}

// An on-device model loading its weights before the first token: an indeterminate ring, no invented progress.
// design: 20-conversation.html#Conversation · loading model
export function PreparingIndicator({
  model,
}: PreparingIndicatorProps): React.ReactElement {
  const colors = useThemeColors();

  return (
    <HStack
      align="center"
      style={{ gap: componentLayout.replyStatus.gap }}
      testID="reply-preparing"
    >
      <Spinner size={iconSize.lg} color={colors.signatureInk} />
      <Text variant="subhead" tone="muted" className="flex-1">
        {`Preparing ${formatModelName(model)} for first use…`}
      </Text>
    </HStack>
  );
}
