// The named-step timeline inside ThinkingBlock: one row per step, joined by a rail that draws as the next step lands.

import React, { useEffect } from "react";
import { View } from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import Check from "lucide-react-native/icons/check";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { AnimatedHStack } from "@/components/ui/AnimatedStack";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Pressable } from "@/components/ui/Pressable";
import { Spinner } from "@/components/ui/Spinner";
import { Text } from "@/components/ui/Text";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, timings } from "@/lib/design/tokens";
import { springEasing } from "@/lib/design/motion";
import type { ThinkingStep } from "@/modules/chat/lib/thinkingSteps";

const LIVE_LINES_SHOWN = 2;

interface StepRailProps {
  shouldDraw: boolean;
}

// design: 20-conversation.html#Conversation · thinking live
// The line joining a step to the next. Live, it draws down from the step as the next one lands.
function StepRail({ shouldDraw }: StepRailProps): React.ReactElement {
  const colors = useThemeColors();
  const isReduced = useReducedMotion();
  const layout = componentLayout.thinkingSteps;
  const drawn = useSharedValue(shouldDraw && !isReduced ? 0 : 1);
  useEffect(() => {
    drawn.value = withTiming(1, { duration: timings.base, easing: springEasing });
  }, [drawn]);
  const drawStyle = useAnimatedStyle(() => ({ transform: [{ scaleY: drawn.value }] }));
  return (
    <Animated.View
      className="flex-1"
      style={[
        {
          width: layout.rail,
          marginTop: layout.railTop,
          borderRadius: layout.rail,
          backgroundColor: colors.separatorOpaque,
          transformOrigin: "top",
        },
        drawStyle,
      ]}
    />
  );
}

export interface StepRowProps {
  step: ThinkingStep;
  isLast: boolean;
  isActive: boolean;
  isOpen: boolean;
  seconds: number | null;
  // Delay before this step arrives: 40ms apart when the list opens, none for a step that lands live.
  delayMs: number;
  // Reasoning is streaming, so a rail that appears is drawn rather than shown.
  isLive: boolean;
  onToggle: () => void;
}
// design: 20-conversation.html#Conversation · thinking expanded
export function StepRow({
  step,
  isLast,
  isActive,
  isOpen,
  seconds,
  delayMs,
  isLive,
  onToggle,
}: StepRowProps): React.ReactElement {
  const colors = useThemeColors();
  const isReduced = useReducedMotion();
  const layout = componentLayout.thinkingSteps;
  const arrive = useSharedValue(0);
  useEffect(() => {
    // Reduce Motion keeps the fade and drops the rise, so the fade must run through the setting.
    arrive.value = withDelay(
      delayMs,
      withTiming(1, { duration: timings.base, easing: springEasing, reduceMotion: ReduceMotion.Never }),
      ReduceMotion.Never,
    );
  }, [arrive, delayMs]);
  const rise = useSharedValue(isReduced ? 0 : layout.rise);
  useEffect(() => {
    rise.value = isReduced ? 0 : layout.rise;
  }, [isReduced, rise, layout.rise]);
  const arriveStyle = useAnimatedStyle(() => ({
    opacity: arrive.value,
    transform: [{ translateY: (1 - arrive.value) * rise.value }],
  }));
  const lines = isActive ? step.lines.slice(-LIVE_LINES_SHOWN) : step.lines;
  const Chevron = isOpen ? ChevronDown : ChevronRight;
  return (
    <AnimatedHStack
      gap={layout.markGap}
      align="stretch"
      style={arriveStyle}
      testID="thinking-step"
    >
      <View className="items-center" style={{ width: layout.mark }}>
        {isActive ? (
          <Spinner size={layout.mark} color={colors.signatureInk} />
        ) : (
          <View
            className="items-center justify-center rounded-full bg-fill-secondary"
            style={{ width: layout.mark, height: layout.mark }}
          >
            <Check
              size={layout.checkIcon}
              color={colors.labelSecondary}
              strokeWidth={layout.checkStroke}
            />
          </View>
        )}
        {isLast ? null : <StepRail shouldDraw={isLive} />}
      </View>
      <View
        className="flex-1"
        style={{ paddingBottom: isLast ? 0 : layout.stepGap }}
      >
        <Pressable
          onPress={onToggle}
          scale={1}
          hasHaptic={false}
          accessibilityLabel={step.title}
          accessibilityState={{ expanded: isOpen }}
        >
          <HStack gap={layout.titleGap} style={{ minHeight: layout.titleHeight }}>
            <Text variant="subhead" weight="medium" className="flex-1">
              {step.title}
            </Text>
            {seconds !== null && !isActive ? (
              <Text variant="caption1" tone="muted">
                {`${seconds}s`}
              </Text>
            ) : null}
            <Icon icon={Chevron} size={layout.chevron} stroke="heavy" color={colors.labelTertiary} />
          </HStack>
        </Pressable>
        {isOpen && lines.length > 0 ? (
          <View style={{ paddingTop: layout.bodyTop, gap: layout.bodyGap }}>
            {lines.map((line, index) => (
              <Text
                key={index}
                variant="footnote"
                tone="muted"
                style={{ lineHeight: layout.bodyLineHeight }}
                selectable
              >
                {line}
              </Text>
            ))}
          </View>
        ) : null}
      </View>
    </AnimatedHStack>
  );
}
