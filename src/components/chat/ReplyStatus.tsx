// Live status lines under a streaming reply (design .q-status): a signature-ink glyph and one quiet sentence.

import React from "react";
import { Text, View } from "react-native";
import Globe from "lucide-react-native/icons/globe";
import { toolStatusLine } from "@/components/chat/replyCopy";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { iconSize, strokeWidth } from "@/lib/design/tokens";
import type { ToolActivity } from "@/modules/chat/stores/streaming.store";

export interface SearchingIndicatorProps {
  activity: ToolActivity;
}

// Mid-stream tool status stacked beneath any reasoning/answer while a web tool runs (it never replaces them).
export function SearchingIndicator({
  activity,
}: SearchingIndicatorProps): React.ReactElement {
  const colors = useThemeColors();
  const line = toolStatusLine(activity.name, activity.query);
  return (
    <View className="flex-row items-start gap-1.5">
      <View className="pt-0.5">
        <Globe
          size={iconSize.md}
          color={colors.signatureInk}
          strokeWidth={strokeWidth.regular}
        />
      </View>
      <Text className="flex-1 font-sans text-subhead text-label-secondary">
        {line.label}{" "}
        <Text className="text-foreground">{line.target}</Text>
      </Text>
    </View>
  );
}
