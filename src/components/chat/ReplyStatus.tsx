// Live status lines under a streaming reply (design .q-status): a signature-ink glyph and one quiet sentence.

import React from "react";
import { Text, View } from "react-native";
import Globe from "lucide-react-native/icons/globe";
import { Spinner } from "@/components/ui/Spinner";
import { toolStatusLine } from "@/components/chat/replyCopy";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { iconSize, strokeWidth } from "@/lib/design/tokens";
import type { ToolActivity } from "@/modules/chat/stores/streaming.store";
import { splitModelName } from "@/modules/models/lib/localModels";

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
          strokeWidth={strokeWidth.medium}
        />
      </View>
      <Text className="flex-1 font-sans text-subhead text-label-secondary">
        {line.label}{" "}
        <Text className="text-foreground">{line.target}</Text>
      </Text>
    </View>
  );
}

export interface PreparingIndicatorProps {
  model: string;
}

// An on-device model loading its weights before the first token: an indeterminate ring, no invented progress.
export function PreparingIndicator({
  model,
}: PreparingIndicatorProps): React.ReactElement {
  const colors = useThemeColors();
  // Named as the picker names it, without the on-device build suffix.
  const { family, tag } = splitModelName(model);
  return (
    <View
      className="flex-row items-center gap-1.5"
      testID="reply-preparing"
    >
      <Spinner size={iconSize.lg} color={colors.signatureInk} />
      <Text className="flex-1 font-sans text-subhead text-label-secondary">
        {`Preparing ${tag === "" ? family : `${family}:${tag}`} for first use…`}
      </Text>
    </View>
  );
}
