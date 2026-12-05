// Reasoning under a reply: a pill that opens a named-step timeline, or quiet inline text for models that give no step names.
// Open while it streams, collapsed once the answer lands or the turn is past.

import React, { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Text as RNText, View } from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import Brain from "lucide-react-native/icons/brain";
import Check from "lucide-react-native/icons/check";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Pressable } from "@/components/ui/Pressable";
import { ShimmerText } from "@/components/ui/ShimmerText";
import { Spinner } from "@/components/ui/Spinner";
import { Text } from "@/components/ui/Text";
import { thoughtLabel } from "@/components/chat/replyCopy";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, timings } from "@/lib/design/tokens";
import { springEasing } from "@/lib/design/motion";
import {
  extendStepStarts,
  parseThinkingSteps,
  stepSeconds,
  type ThinkingStep,
} from "@/modules/chat/lib/thinkingSteps";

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
  // When each named step began, as saved with the reply; empty for rows saved before steps were timed.
  stepStarts?: readonly number[];
  // Where the block opens before the reader touches it; nothing in the app sets these, a frame preview does.
  initialOpen?: boolean;
  initialOpenStep?: number | null;
}

// Reasoning arrives as blank-line separated paragraphs; each becomes its own quiet line under the rule.
const PARAGRAPH_BREAK = /\n{2,}/;
const REASONING_PARAGRAPH_GAP = 9;
const REASONING_RULE_PAD_Y = 2;
// The pill's parts and a step title's parts sit 6 apart; the open body starts 12 under the pill and ends 4 above the answer.
const ROW_GAP = 6;
const BODY_TOP = 12;
const BODY_BOTTOM = 4;
const HEADER_ICON_SIZE = 15;
const STEP_CHECK_SIZE = 12;
const STEP_CHECK_STROKE = 2.8;
const STEP_CHEVRON_SIZE = 13;
const LIVE_LINES_SHOWN = 2;
const EMPTY_STARTS: readonly number[] = [];

// design: 20-conversation.html#Conversation · thinking live
// The line joining a step to the next. Live, it draws down from the step as the next one lands.
function StepRail({ shouldDraw }: { shouldDraw: boolean }): React.ReactElement {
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

interface StepRowProps {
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
function StepRow({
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
  const rise = isReduced ? 0 : layout.rise;
  const arriveStyle = useAnimatedStyle(() => ({
    opacity: arrive.value,
    transform: [{ translateY: (1 - arrive.value) * rise }],
  }));
  const lines = isActive ? step.lines.slice(-LIVE_LINES_SHOWN) : step.lines;
  const Chevron = isOpen ? ChevronDown : ChevronRight;
  return (
    <Animated.View
      className="flex-row"
      style={[{ gap: layout.markGap }, arriveStyle]}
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
              size={STEP_CHECK_SIZE}
              color={colors.labelSecondary}
              strokeWidth={STEP_CHECK_STROKE}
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
          <HStack gap={ROW_GAP} style={{ minHeight: layout.titleHeight }}>
            <Text variant="subhead" weight="medium" className="flex-1">
              {step.title}
            </Text>
            {seconds !== null && !isActive ? (
              <Text variant="caption1" tone="muted">
                {`${seconds}s`}
              </Text>
            ) : null}
            <Icon icon={Chevron} size={STEP_CHEVRON_SIZE} stroke="heavy" color={colors.labelTertiary} />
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
    </Animated.View>
  );
}

// design: 20-conversation.html#Conversation · thinking (unnamed steps)
function ThinkingBlockImpl({
  thinking,
  isStreaming,
  hasContent,
  isWorking,
  thinkingTimeStart = null,
  thinkingTimeEnd = null,
  stepStarts = EMPTY_STARTS,
  initialOpen,
  initialOpenStep = null,
}: ThinkingBlockProps): React.ReactElement {
  const colors = useThemeColors();
  // Open derived from the live state every render (no stored flag to desync and stick open on a finished turn):
  // open while reasoning streams, collapsed otherwise; a manual tap overrides until the phase flips.
  const liveThinking = isStreaming && !hasContent;
  const [openOverride, setOpenOverride] = useState<boolean | null>(initialOpen ?? null);
  const open = openOverride ?? liveThinking;
  const isFirstPhase = useRef<boolean>(true);
  useEffect(() => {
    // The first run is the mount itself, which must not discard the initial state.
    if (isFirstPhase.current) {
      isFirstPhase.current = false;
      return;
    }
    setOpenOverride(null);
  }, [liveThinking]);
  const progress = useSharedValue(liveThinking ? 1 : 0);
  useEffect(() => {
    progress.value = withTiming(open ? 1 : 0, {
      duration: timings.base,
      easing: springEasing,
    });
  }, [open, progress]);
  const steps = useMemo(() => parseThinkingSteps(thinking), [thinking]);
  const stepCount = steps?.length ?? 0;
  // The step being run is the newest one; a step that has a successor is finished.
  const activeIndex = liveThinking && stepCount > 0 ? stepCount - 1 : -1;
  // While live, starts are noted as each step lands; once saved, the stored ones win.
  const liveStarts = useRef<number[]>([]);
  if (liveThinking && stepCount > liveStarts.current.length) {
    liveStarts.current = extendStepStarts(
      liveStarts.current,
      stepCount,
      Date.now(),
    );
  }
  const starts = stepStarts.length > 0 ? stepStarts : liveStarts.current;
  const seconds = useMemo(
    () => stepSeconds(starts, stepCount, thinkingTimeEnd),
    [starts, stepCount, thinkingTimeEnd],
  );
  // One step unfolds at a time, the one the reader tapped.
  const [openStep, setOpenStep] = useState<number | null>(initialOpenStep);
  const paragraphs = thinking
    .split(PARAGRAPH_BREAK)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  const bodyAnimStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
  }));
  const label = liveThinking
    ? "Thinking"
    : thoughtLabel(thinkingTimeStart, thinkingTimeEnd);
  const suffix =
    steps === null
      ? null
      : liveThinking
        ? `· step ${stepCount}`
        : open
          ? `· ${stepCount} ${stepCount === 1 ? "step" : "steps"}`
          : null;
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <View className="items-start" style={{ alignSelf: "stretch" }}>
      <Pressable
        onPress={(): void => setOpenOverride(!open)}
        hasHaptic={false}
        accessibilityLabel={open ? "Hide thinking" : "Show thinking"}
        accessibilityState={{ expanded: open }}
        testID="thinking-block-toggle"
      >
        <HStack
          gap={ROW_GAP}
          className="rounded-full bg-fill-tertiary"
          style={{
            minHeight: componentLayout.thinkingPill.height,
            paddingLeft: componentLayout.thinkingPill.padLeft,
            paddingRight: componentLayout.thinkingPill.padRight,
          }}
        >
          {/* Live work is marked in the signature ink; once landed the glyph settles to tertiary. */}
          <Icon
            icon={Brain}
            size={HEADER_ICON_SIZE}
            stroke="medium"
            color={liveThinking ? colors.signatureInk : colors.labelTertiary}
          />
          <View>
            <ShimmerText
              text={label}
              isActive={isWorking}
              className="font-sans font-medium text-base"
              baseColor={colors.mutedForeground}
            />
          </View>
          {suffix !== null ? (
            // 14pt, off the iOS ramp: it matches the shimmering label beside it.
            <RNText className="font-sans text-base text-label-secondary">
              {suffix}
            </RNText>
          ) : null}
          <Icon icon={Chevron} size="sm" stroke="heavy" color={colors.labelTertiary} />
        </HStack>
      </Pressable>
      {open && steps !== null ? (
        <View
          className="self-stretch"
          style={{
            paddingLeft: componentLayout.thinkingSteps.indent,
            marginTop: BODY_TOP,
            marginBottom: liveThinking ? 0 : BODY_BOTTOM,
          }}
          testID="thinking-steps"
        >
          {steps.map((step, index) => (
            <StepRow
              key={index}
              step={step}
              isLast={index === stepCount - 1}
              isActive={index === activeIndex}
              isOpen={index === activeIndex || openStep === index}
              seconds={seconds[index] ?? null}
              delayMs={
                liveThinking ? 0 : index * componentLayout.thinkingSteps.stagger
              }
              isLive={liveThinking}
              onToggle={(): void =>
                setOpenStep(openStep === index ? null : index)
              }
            />
          ))}
        </View>
      ) : null}
      {open && steps === null ? (
        <Animated.View
          style={[
            bodyAnimStyle,
            {
              marginTop: BODY_TOP,
              marginBottom: liveThinking ? 0 : BODY_BOTTOM,
              marginLeft: componentLayout.reasoningRule.marginLeft,
              paddingLeft: componentLayout.reasoningRule.paddingLeft,
              paddingVertical: REASONING_RULE_PAD_Y,
              borderLeftWidth: StyleSheet.hairlineWidth,
              borderLeftColor: colors.separatorOpaque,
              gap: REASONING_PARAGRAPH_GAP,
            },
          ]}
        >
          {paragraphs.map((paragraph, index) => (
            <Text
              key={index}
              variant="footnote"
              tone="muted"
              style={{ lineHeight: componentLayout.thinkingSteps.bodyLineHeight }}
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
