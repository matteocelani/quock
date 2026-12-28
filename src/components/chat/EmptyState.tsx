// Shown when a chat has zero messages: the bear on a soft Aqua aura, a greeting by time of day and a quieter question. It shrinks as the keyboard rises, and it fades out when it no longer fits.

import React, { useCallback, useEffect } from "react";
import { type LayoutChangeEvent } from "react-native";
import Animated, {
  interpolate,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { HeroBear } from "@/components/chat/HeroBear";
import { AnimatedStack } from "@/components/ui/AnimatedStack";
import { AnimatedText } from "@/components/ui/AnimatedText";
import { springEasing } from "@/lib/design/motion";
import { componentLayout } from "@/lib/design/tokens";
import { typeRamp } from "@/lib/design/tokens/type";
import { useDevice } from "@/lib/device/DeviceProvider";
import { useKeyboardRise } from "@/lib/device/useKeyboardRise";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import { EMPTY_STATE_FADE_MS } from "@/modules/chat/constants";
import { heroCopyFor, type HeroCopy } from "@/modules/chat/lib/greeting";
import {
  homeHeroRoom,
  type HomeHeroLayout,
} from "@/modules/chat/lib/homeHeroRoom";

export interface EmptyStateProps {
  // Compact with the keyboard down too (the attach panel is up).
  isCompact?: boolean;
  isHidden?: boolean;
  // Centres the hero in this room, never further than maxTopGap below its top; without it the hero centres in its parent.
  room?: HomeHeroLayout;
  // Previews only: the copy to show instead of the one the account would get.
  heroOverride?: HeroCopy;
}

const LAYOUT = componentLayout.emptyState;
// Full on the left, compact on the right.
const REST = [0, 1];
const TOP_GAP = [LAYOUT.maxTopGap, LAYOUT.compact.maxTopGap];
const GAP = [LAYOUT.gap, LAYOUT.compact.gap];
const TEXT_GAP = [LAYOUT.textGap, LAYOUT.compact.textGap];
const FADE_GAP = LAYOUT.fadeGap;
const TITLE_SIZE = [LAYOUT.greetingStyle.fontSize, typeRamp.title2.fontSize];
const TITLE_LINE = [
  LAYOUT.greetingStyle.lineHeight,
  typeRamp.title2.lineHeight,
];
const TITLE_TRACKING = [
  LAYOUT.greetingStyle.letterSpacing,
  LAYOUT.compact.greetingTracking,
];
const SUBTITLE_SIZE = [typeRamp.body.fontSize, typeRamp.callout.fontSize];
const SUBTITLE_LINE = [typeRamp.body.lineHeight, typeRamp.callout.lineHeight];

// design: 10-home.html#Home · empty
// design: 10-home.html#Home · evening
export function EmptyState({ isCompact = false, isHidden = false, room, heroOverride }: EmptyStateProps): React.ReactElement {
  const { user } = useAuth();
  // The room's bottom is measured up from the window's bottom edge, so the hero is compared against the window.
  const windowHeight = useDevice().window.height;
  const keyboard = useKeyboardRise();
  const minCompactness = isCompact ? 1 : 0;
  const compactness = useDerivedValue(
    () => Math.max(keyboard.progress.value, minCompactness),
    [minCompactness],
  );
  const liveRoom = useDerivedValue(
    () =>
      room === undefined
        ? null
        : homeHeroRoom({
            ...room,
            keyboardHeight: keyboard.openHeight.value,
            keyboardProgress: keyboard.progress.value,
          }),
    [room],
  );
  // The hero's bottom edge within the room, so it can tell when the growing composer would cover it.
  const heroBottom = useSharedValue<number>(0);
  const handleHeroLayout = useCallback(
    (e: LayoutChangeEvent): void => {
      const { y, height } = e.nativeEvent.layout;
      heroBottom.value = y + height;
    },
    [heroBottom],
  );
  // Hero fade-in driven by explicit shared value so it fires once at mount, not on every parent re-render.
  const opacity = useSharedValue(0);
  useEffect(() => {
    opacity.value = withTiming(1, {
      duration: EMPTY_STATE_FADE_MS,
      easing: springEasing,
    });
  }, [opacity]);
  const hiddenProgress = useSharedValue(isHidden ? 1 : 0);
  // Judged at rest: on the way the measured bottom trails the keyboard and would call a hero that fits covered.
  useAnimatedReaction(
    () => {
      const at = liveRoom.value;
      if (keyboard.isMoving.value) return null;
      const isCovered =
        at !== null &&
        heroBottom.value > 0 &&
        at.top + heroBottom.value + FADE_GAP > windowHeight - at.visibleBottom;
      return isHidden || isCovered;
    },
    (isGone, wasGone) => {
      if (isGone === null || isGone === wasGone) return;
      hiddenProgress.value = withTiming(isGone ? 1 : 0, {
        duration: EMPTY_STATE_FADE_MS,
        easing: springEasing,
      });
    },
    [isHidden, windowHeight],
  );
  const frameStyle = useAnimatedStyle(() => {
    const at = liveRoom.value;
    const fade = { opacity: opacity.value * (1 - hiddenProgress.value) };
    return at === null ? fade : { ...fade, top: at.top, bottom: at.bottom };
  });
  const topSpacerStyle = useAnimatedStyle(() => ({
    flex: liveRoom.value?.topShare ?? 0,
    maxHeight: interpolate(compactness.value, REST, TOP_GAP),
  }));
  const bottomSpacerStyle = useAnimatedStyle(() => ({
    flex: 1 - (liveRoom.value?.topShare ?? 0),
  }));
  const stackStyle = useAnimatedStyle(() => ({
    gap: interpolate(compactness.value, REST, GAP),
  }));
  const textStackStyle = useAnimatedStyle(() => ({
    gap: interpolate(compactness.value, REST, TEXT_GAP),
  }));
  const titleStyle = useAnimatedStyle(() => ({
    fontSize: interpolate(compactness.value, REST, TITLE_SIZE),
    lineHeight: interpolate(compactness.value, REST, TITLE_LINE),
    letterSpacing: interpolate(compactness.value, REST, TITLE_TRACKING),
  }));
  const subtitleStyle = useAnimatedStyle(() => ({
    fontSize: interpolate(compactness.value, REST, SUBTITLE_SIZE),
    lineHeight: interpolate(compactness.value, REST, SUBTITLE_LINE),
  }));
  const hero = heroOverride ?? heroCopyFor(new Date().getHours(), user?.firstname);
  return (
    <Animated.View
      pointerEvents="none"
      style={frameStyle}
      className={room === undefined ? "flex-1 items-center justify-center px-6" : "absolute left-0 right-0 items-center px-6"}
    >
      {room === undefined ? null : <Animated.View style={topSpacerStyle} />}
      <AnimatedStack
        align="center"
        style={stackStyle}
        onLayout={handleHeroLayout}
      >
        <HeroBear compactness={compactness} />
        <AnimatedStack align="center" style={textStackStyle}>
          {/* The greeting is off the ramp at full size: its style sets the size the variant would. */}
          <AnimatedText
            weight="bold"
            className="text-center"
            style={titleStyle}
          >
            {hero.title}
          </AnimatedText>
          <AnimatedText
            tone="muted"
            className="text-center"
            style={subtitleStyle}
          >
            {hero.subtitle}
          </AnimatedText>
        </AnimatedStack>
      </AnimatedStack>
      {room === undefined ? null : <Animated.View style={bottomSpacerStyle} />}
    </Animated.View>
  );
}
