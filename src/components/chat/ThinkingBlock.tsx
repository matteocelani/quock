// Reasoning under a reply: a pill that opens a named-step timeline, or quiet inline text for models that give no step names.
// Open while it streams, collapsed once the answer lands or the turn is past.

import React, { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import Brain from "lucide-react-native/icons/brain";
import { Chip } from "@/components/patterns/Chip";
import { MacStepRow, MacThinkingHeader } from "@/components/mac/thread/MacThinking";
import { AnimatedStack } from "@/components/ui/AnimatedStack";
import { Text } from "@/components/ui/Text";
import { thoughtLabel } from "@/components/chat/replyCopy";
import { StepRow } from "@/components/chat/ThinkingSteps";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, timings } from "@/lib/design/tokens";
import { springEasing } from "@/lib/design/motion";
import {
  extendStepStarts,
  parseThinkingSteps,
  stepSeconds,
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
  isInitiallyOpen?: boolean;
  initialOpenStep?: number | null;
}

// Reasoning arrives as blank-line separated paragraphs; each becomes its own quiet line under the rule.
const PARAGRAPH_BREAK = /\n{2,}/;
const Step = IS_MAC_BUILD ? MacStepRow : StepRow;
const EMPTY_STARTS: readonly number[] = [];

// design: 20-conversation.html#Conversation · thinking (unnamed steps)
function ThinkingBlockImpl({
  thinking,
  isStreaming,
  hasContent,
  isWorking,
  thinkingTimeStart = null,
  thinkingTimeEnd = null,
  stepStarts = EMPTY_STARTS,
  isInitiallyOpen,
  initialOpenStep = null,
}: ThinkingBlockProps): React.ReactElement {
  const colors = useThemeColors();
  // Open derived from the live state every render (no stored flag to desync and stick open on a finished turn):
  // open while reasoning streams, collapsed otherwise; a manual tap overrides until the phase flips.
  const liveThinking = isStreaming && !hasContent;
  const [openOverride, setOpenOverride] = useState<boolean | null>(isInitiallyOpen ?? null);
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
  return (
    <View className="items-start self-stretch">
      {/* Live work is marked in the signature ink; once landed the glyph settles to tertiary. */}
      {IS_MAC_BUILD ? (
        <MacThinkingHeader label={label} detail={suffix} isLive={liveThinking} isOpen={open} onPress={(): void => setOpenOverride(!open)} />
      ) : (
      <Chip
        variant="disclosure"
        icon={Brain}
        tint={liveThinking ? colors.signatureInk : undefined}
        label={label}
        detail={suffix}
        isShimmering={isWorking}
        isOpen={open}
        onPress={(): void => setOpenOverride(!open)}
        accessibilityLabel={open ? "Hide thinking" : "Show thinking"}
        testID="thinking-block-toggle"
      />
      )}
      {open && steps !== null ? (
        <View
          className="self-stretch"
          style={{
            paddingLeft: componentLayout.thinkingSteps.indent,
            marginTop: componentLayout.thinkingSteps.openTop,
            marginBottom: liveThinking ? 0 : componentLayout.thinkingSteps.openBottom,
          }}
          testID="thinking-steps"
        >
          {steps.map((step, index) => (
            <Step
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
        <AnimatedStack
          style={[
            bodyAnimStyle,
            {
              marginTop: componentLayout.thinkingSteps.openTop,
              marginBottom: liveThinking ? 0 : componentLayout.thinkingSteps.openBottom,
              marginLeft: componentLayout.reasoningRule.marginLeft,
              paddingLeft: componentLayout.reasoningRule.paddingLeft,
              paddingVertical: componentLayout.reasoningRule.padY,
              borderLeftWidth: StyleSheet.hairlineWidth,
              borderLeftColor: colors.separatorOpaque,
              gap: componentLayout.reasoningRule.paragraphGap,
            },
          ]}
        >
          {paragraphs.map((paragraph, index) => (
            <Text
              key={index}
              variant={IS_MAC_BUILD ? "callout" : "footnote"}
              tone="muted"
              style={{ lineHeight: componentLayout.thinkingSteps.bodyLineHeight }}
              selectable
              testID={index === 0 ? "thinking-block-body" : undefined}
            >
              {paragraph}
            </Text>
          ))}
        </AnimatedStack>
      ) : null}
    </View>
  );
}

// Memoized: props are primitive, so it only re-renders when thinking/isStreaming/hasContent actually change.
export const ThinkingBlock = React.memo(ThinkingBlockImpl);
