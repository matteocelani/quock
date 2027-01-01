// Reasoning on the Mac: a triangle and one quiet line, and the steps hanging under it on a thin rail.

import React from "react";
import { View } from "react-native";
import Brain from "lucide-react-native/icons/brain";
import Check from "lucide-react-native/icons/check";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { AnsweringDots } from "@/components/chat/AnsweringDots";
import type { StepRowProps } from "@/components/chat/ThinkingSteps";
import { MacPressable } from "@/components/mac/MacPressable";
import { MacMeta } from "@/components/mac/thread/MacMeta";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Stack } from "@/components/ui/Stack";
import { Text } from "@/components/ui/Text";
import { componentLayout } from "@/lib/design/tokens";
import { macThread } from "@/lib/design/tokens/components/macThread";
import { grow, useReadingScale } from "@/lib/device/readingScale";
import { useThemeColors } from "@/lib/theme/ThemeContext";

const STEPS = macThread.steps;
const LIVE_LINES_SHOWN = 2;

export interface MacThinkingHeaderProps {
  // "Thinking" or "Thought for 8s", and what follows it ("· step 3").
  label: string;
  detail: string | null;
  isLive: boolean;
  isOpen: boolean;
  onPress: () => void;
}

// design: 20-conversation.mac.html#Mac · Conversation · thinking live
export function MacThinkingHeader({ label, detail, isLive, isOpen, onPress }: MacThinkingHeaderProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <MacPressable
      onPress={onPress}
      accessibilityLabel={isOpen ? "Hide thinking" : "Show thinking"}
      accessibilityState={{ expanded: isOpen }}
      testID="thinking-block-toggle"
    >
      <MacMeta
        leading={
          <>
            <Icon icon={isOpen ? ChevronDown : ChevronRight} size={macThread.thinking.chevron} stroke="max" tone="muted" />
            {isLive ? <Icon icon={Brain} size={macThread.thinking.brain} color={colors.signatureInk} /> : null}
          </>
        }
        text={detail === null ? label : `${label} ${detail}`}
        trailing={isLive ? <AnsweringDots dot={macThread.thinking.dot} gap={macThread.thinking.dotGap} /> : null}
      />
    </MacPressable>
  );
}

// design: 20-conversation.mac.html#Mac · Conversation · thinking expanded
export function MacStepRow({ step, isLast, isActive, isOpen, seconds, onToggle }: StepRowProps): React.ReactElement {
  const colors = useThemeColors();
  const scale = useReadingScale();
  const lines = isActive ? step.lines.slice(-LIVE_LINES_SHOWN) : step.lines;
  const lineHeight = grow(STEPS.lineHeight, scale);
  // The column holds the rail's room itself: a rail that lands as its step folds does not grow the row it flexes in.
  const markHeight = isLast ? lineHeight : lineHeight + STEPS.railMin;
  return (
    <HStack align="stretch" style={{ gap: STEPS.gap, paddingBottom: isLast ? 0 : STEPS.between }} testID="thinking-step">
      <View className="items-center" style={{ width: STEPS.mark, minHeight: markHeight }}>
        <View className="items-center justify-center" style={{ height: lineHeight }}>
          {isActive ? (
            <View
              className="rounded-full"
              style={{ width: STEPS.dot, height: STEPS.dot, backgroundColor: colors.signatureInk }}
            />
          ) : (
            <Icon icon={Check} size={STEPS.check} stroke="max" tone="muted" />
          )}
        </View>
        {isLast ? null : (
          <View className="flex-1" style={{ width: STEPS.rail, backgroundColor: colors.separatorOpaque }} />
        )}
      </View>
      <View className="flex-1">
        <MacPressable onPress={onToggle} accessibilityLabel={step.title} accessibilityState={{ expanded: isOpen }}>
          <HStack style={{ minHeight: lineHeight, gap: STEPS.headGap }}>
            <Text variant="callout" weight="medium" className="shrink">
              {step.title}
            </Text>
            {seconds !== null && !isActive ? <Text variant="callout" tone="muted">{`${seconds}s`}</Text> : null}
            <Icon icon={isOpen ? ChevronDown : ChevronRight} size={STEPS.chevron} stroke="max" tone="muted" />
          </HStack>
        </MacPressable>
        {isOpen && lines.length > 0 ? (
          <Stack style={{ gap: STEPS.textGap, paddingTop: STEPS.textTop, paddingBottom: STEPS.textBottom }}>
            {lines.map((line, index) => (
              <Text
                key={index}
                variant="callout"
                tone="muted"
                style={{ lineHeight: componentLayout.thinkingSteps.bodyLineHeight }}
                selectable
              >
                {line}
              </Text>
            ))}
          </Stack>
        ) : null}
      </View>
    </HStack>
  );
}
