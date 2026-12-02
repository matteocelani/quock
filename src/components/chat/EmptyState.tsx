// Shown when a chat has zero messages: the bear on a soft Aqua aura, a greeting by time of day and a quieter question.

import React, { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import QuockSvg from "@/assets/icons/Quock.svg";
import { springEasing } from "@/lib/design/motion";
import { componentLayout } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import { EMPTY_STATE_FADE_MS } from "@/modules/chat/constants";
import { greetingFor } from "@/modules/chat/lib/greeting";

const AURA = componentLayout.emptyState.auraSize;
const TILE = componentLayout.emptyState.tileSize;

export function EmptyState(): React.ReactElement {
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
  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const greeting = greetingFor(new Date().getHours(), user?.firstname);
  return (
    <Animated.View style={animatedStyle} className="flex-1 items-center justify-center px-6">
      <View className="items-center" style={{ gap: componentLayout.emptyState.gap }}>
        <View className="items-center justify-center" style={{ width: TILE, height: TILE }}>
          {/* Light, not paint: the signature only glows behind the bear and never touches text or controls. */}
          <View pointerEvents="none" style={{ position: "absolute", width: AURA, height: AURA }}>
            <Svg width={AURA} height={AURA}>
              <Defs>
                <RadialGradient id="aura" cx="50%" cy="50%" r="50%">
                  <Stop offset="0" stopColor={colors.signature} stopOpacity={componentLayout.emptyState.auraOpacity} />
                  <Stop offset="1" stopColor={colors.signature} stopOpacity={0} />
                </RadialGradient>
              </Defs>
              <Rect width={AURA} height={AURA} fill="url(#aura)" />
            </Svg>
          </View>
          <View
            className="items-center justify-center bg-surface-raised-card"
            style={{ width: TILE, height: TILE, borderRadius: componentLayout.emptyState.tileRadius, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.separator }}
          >
            <QuockSvg width={componentLayout.emptyState.bearSize} height={componentLayout.emptyState.bearSize} color={colors.foreground} />
          </View>
        </View>
        <View className="items-center" style={{ gap: 4 }}>
          <Text className="font-sans font-bold text-foreground text-center" style={componentLayout.emptyState.greetingStyle}>
            {greeting}
          </Text>
          <Text className="font-sans text-body text-label-secondary text-center">
            What can I help with?
          </Text>
        </View>
      </View>
    </Animated.View>
  );
}
