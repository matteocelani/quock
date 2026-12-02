// Shown when a chat has zero messages: the bear on a soft Aqua aura, a greeting by time of day and a quieter question. With the keyboard up it shrinks, and it fades out when it no longer fits.

import React, { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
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

export interface EmptyStateProps {
  isCompact?: boolean;
  isHidden?: boolean;
<<<<<<< HEAD
  // Previews only: the copy to show instead of the one the account would get.
  heroOverride?: HeroCopy;
}

export function EmptyState({ isCompact = false, isHidden = false, heroOverride }: EmptyStateProps): React.ReactElement {
=======
  // Overrides the time-of-day greeting (the first-run welcome, and previews).
  greeting?: string;
}

export function EmptyState({ isCompact = false, isHidden = false, greeting: greetingOverride }: EmptyStateProps): React.ReactElement {
>>>>>>> worktree-agent-afea273f02b6f08cf
  const layout = componentLayout.emptyState;
  const tile = isCompact ? layout.compact.tileSize : layout.tileSize;
  const tileRadius = isCompact ? layout.compact.tileRadius : layout.tileRadius;
  const bear = isCompact ? layout.compact.bearSize : layout.bearSize;
  const colors = useThemeColors();
  const { user } = useAuth();
  // Hero fade-in driven by explicit shared value so it fires once at mount, not on every parent re-render.
  const opacity = useSharedValue(0);
  useEffect(() => {
    opacity.value = withTiming(1, {
      duration: EMPTY_STATE_FADE_MS,
      easing: springEasing,
    });
  }, [opacity]);
  const hiddenProgress = useSharedValue(isHidden ? 1 : 0);
  useEffect(() => {
    hiddenProgress.value = withTiming(isHidden ? 1 : 0, { duration: EMPTY_STATE_FADE_MS, easing: springEasing });
  }, [isHidden, hiddenProgress]);
  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value * (1 - hiddenProgress.value) }));
<<<<<<< HEAD
  const hero = heroOverride ?? heroCopyFor(new Date().getHours(), user?.firstname);
=======
  const greeting = greetingOverride ?? greetingFor(new Date().getHours(), user?.firstname);
>>>>>>> worktree-agent-afea273f02b6f08cf
  return (
    <Animated.View style={animatedStyle} className="flex-1 items-center justify-center px-6">
      <View className="items-center" style={{ gap: isCompact ? layout.compact.gap : layout.gap }}>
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
    </Animated.View>
  );
}
