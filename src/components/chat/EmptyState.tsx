// Shown when a chat has zero messages: the bear on a soft Aqua aura, a greeting by time of day and a quieter question. With the keyboard up it shrinks, and it fades out when it no longer fits.

import React, { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View, useWindowDimensions, type LayoutChangeEvent } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import QuockSvg from "@/assets/icons/Quock.svg";
import { SignatureAura } from "@/components/ui/SignatureAura";
import { springEasing } from "@/lib/design/motion";
import { componentLayout } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import { EMPTY_STATE_FADE_MS } from "@/modules/chat/constants";
import { heroCopyFor, type HeroCopy } from "@/modules/chat/lib/greeting";
import type { HeroRoom } from "@/modules/chat/lib/homeHeroRoom";

export interface EmptyStateProps {
  isCompact?: boolean;
  isHidden?: boolean;
  // Centres the hero in this room, never further than maxTopGap below its top; without it the hero centres in its parent.
  room?: HeroRoom;
  // Previews only: the copy to show instead of the one the account would get.
  heroOverride?: HeroCopy;
}

export function EmptyState({ isCompact = false, isHidden = false, room, heroOverride }: EmptyStateProps): React.ReactElement {
  const layout = componentLayout.emptyState;
  const tile = isCompact ? layout.compact.tileSize : layout.tileSize;
  const tileRadius = isCompact ? layout.compact.tileRadius : layout.tileRadius;
  const bear = isCompact ? layout.compact.bearSize : layout.bearSize;
  const colors = useThemeColors();
  const { user } = useAuth();
  const { height: windowHeight } = useWindowDimensions();
  // The hero's bottom edge within the room, so it can tell when the growing composer would cover it.
  const [heroBottom, setHeroBottom] = useState<number>(0);
  const handleHeroLayout = useCallback((e: LayoutChangeEvent): void => {
    const { y, height } = e.nativeEvent.layout;
    setHeroBottom(y + height);
  }, []);
  const isCovered =
    room !== undefined && heroBottom > 0 && room.top + heroBottom + layout.fadeGap > windowHeight - room.visibleBottom;
  const isGone = isHidden || isCovered;
  // Hero fade-in driven by explicit shared value so it fires once at mount, not on every parent re-render.
  const opacity = useSharedValue(0);
  useEffect(() => {
    opacity.value = withTiming(1, {
      duration: EMPTY_STATE_FADE_MS,
      easing: springEasing,
    });
  }, [opacity]);
  const hiddenProgress = useSharedValue(isGone ? 1 : 0);
  useEffect(() => {
    hiddenProgress.value = withTiming(isGone ? 1 : 0, { duration: EMPTY_STATE_FADE_MS, easing: springEasing });
  }, [isGone, hiddenProgress]);
  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value * (1 - hiddenProgress.value) }));
  const hero = heroOverride ?? heroCopyFor(new Date().getHours(), user?.firstname);
  const maxTopGap = isCompact ? layout.compact.maxTopGap : layout.maxTopGap;
  return (
    <Animated.View
      pointerEvents="none"
      style={[room === undefined ? { flex: 1 } : { position: "absolute", left: 0, right: 0, top: room.top, bottom: room.bottom }, animatedStyle]}
      className={room === undefined ? "items-center justify-center px-6" : "items-center px-6"}
    >
      {room === undefined ? null : <View style={{ flex: room.topShare, maxHeight: maxTopGap }} />}
      <View className="items-center" style={{ gap: isCompact ? layout.compact.gap : layout.gap }} onLayout={handleHeroLayout}>
        <View className="items-center justify-center" style={{ width: tile, height: tile }}>
          {isCompact ? null : <SignatureAura />}
          <View
            className="items-center justify-center bg-surface-raised-card"
            style={{ width: tile, height: tile, borderRadius: tileRadius, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.separator }}
          >
            <QuockSvg width={bear} height={bear} color={colors.foreground} />
          </View>
        </View>
        <View className="items-center" style={{ gap: isCompact ? layout.compact.textGap : 4 }}>
          <Text className={isCompact ? "font-sans font-bold text-title-2 text-foreground text-center" : "font-sans font-bold text-foreground text-center"} style={isCompact ? undefined : layout.greetingStyle}>
            {hero.title}
          </Text>
          <Text className={isCompact ? "font-sans text-callout text-label-secondary text-center" : "font-sans text-body text-label-secondary text-center"}>
            {hero.subtitle}
          </Text>
        </View>
      </View>
      {room === undefined ? null : <View style={{ flex: 1 - room.topShare }} />}
    </Animated.View>
  );
}
