// Collapsible reasoning block — open only while it streams live, collapsed once the answer lands or the turn is past.

import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import Brain from "lucide-react-native/icons/brain";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { ShimmerText } from "@/components/ui/ShimmerText";
import { thoughtLabel } from "@/components/chat/replyCopy";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, iconSize, strokeWidth, timings } from "@/lib/design/tokens";
import { springEasing } from "@/lib/design/motion";

export interface ThinkingBlockProps {
  thinking: string;
  // This row is the live-streaming turn, and whether its answer has begun.
  isStreaming: boolean;
  hasContent: boolean;
  // The model is busy and showing nothing for it: the header shimmers so a pause mid-answer reads as work, not a freeze.
  isWorking: boolean;
  // Measured reasoning span, for the "Thought for 8s" label; null on rows saved before it was recorded.
  thinkingTimeStart?: number | null;
  thinkingTimeEnd?: number | null;
}

// Reasoning arrives as blank-line separated paragraphs; each becomes its own quiet line under the rule.
const PARAGRAPH_BREAK = /\n{2,}/;
const REASONING_PARAGRAPH_GAP = 9;

function ThinkingBlockImpl({
  thinking,
  isStreaming,
  hasContent,
  isWorking,
  thinkingTimeStart = null,
  thinkingTimeEnd = null,
}: ThinkingBlockProps): React.ReactElement {
  const colors = useThemeColors();
  // Open derived from the live state every render (no stored flag to desync and stick open on a finished turn):
  // open while reasoning streams, collapsed otherwise; a manual tap overrides until the phase flips.
  const liveThinking = isStreaming && !hasContent;
  const [openOverride, setOpenOverride] = useState<boolean | null>(null);
  const open = openOverride ?? liveThinking;
  useEffect(() => {
    setOpenOverride(null);
  }, [liveThinking]);
  const progress = useSharedValue(liveThinking ? 1 : 0);
  useEffect(() => {
    progress.value = withTiming(open ? 1 : 0, {
      duration: timings.base,
      easing: springEasing,
    });
  }, [open, progress]);
  const paragraphs = thinking
    .split(PARAGRAPH_BREAK)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  const bodyAnimStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
  }));
  return (
    <View className="items-start">
      <Pressable
        onPress={(): void => setOpenOverride(!open)}
        accessibilityRole="button"
        accessibilityLabel={open ? "Hide thinking" : "Show thinking"}
        testID="thinking-block-toggle"
        className="rounded-full bg-fill-tertiary"
      >
        <View
          className="flex-row items-center"
          style={{ minHeight: componentLayout.thinkingPill.height, paddingLeft: componentLayout.thinkingPill.padLeft, paddingRight: componentLayout.thinkingPill.padRight, gap: 6 }}
        >
        {/* Live work is marked in the signature ink; once landed the glyph settles to tertiary. */}
        <Brain
          size={iconSize.sm}
          color={liveThinking ? colors.signatureInk : colors.labelTertiary}
          strokeWidth={strokeWidth.bold}
        />
        <View>
          <ShimmerText
            text={liveThinking ? "Thinking" : thoughtLabel(thinkingTimeStart, thinkingTimeEnd)}
            isActive={isWorking}
            className="font-sans font-medium text-subhead"
            baseColor={colors.mutedForeground}
          />
        </View>
        {open ? (
          <ChevronDown
            size={iconSize.sm}
            color={colors.labelTertiary}
            strokeWidth={strokeWidth.bold}
          />
        ) : (
          <ChevronRight
            size={iconSize.sm}
            color={colors.labelTertiary}
            strokeWidth={strokeWidth.bold}
          />
        )}
        </View>
      </Pressable>
      {open ? (
        <Animated.View
          className="mt-3"
          style={[
            bodyAnimStyle,
            {
              marginLeft: componentLayout.reasoningRule.marginLeft,
              paddingLeft: componentLayout.reasoningRule.paddingLeft,
              borderLeftWidth: StyleSheet.hairlineWidth,
              borderLeftColor: colors.separatorOpaque,
              gap: REASONING_PARAGRAPH_GAP,
            },
          ]}
        >
          {paragraphs.map((paragraph, index) => (
            <Text
              key={index}
              className="font-sans text-footnote text-label-secondary"
              selectable
              testID={index === 0 ? "thinking-block-body" : undefined}
            >
              {paragraph}
            </Text>
          ))}
        </Animated.View>
      ) : null}
    </View>
  );
}

// Memoized: props are primitive, so it only re-renders when thinking/isStreaming/hasContent actually change.
export const ThinkingBlock = React.memo(ThinkingBlockImpl);
