// The ring on a photo still being prepared: a faint track and a rounded arc, with the percentage when the work can say
// how far along it is, and a steady spin when it cannot.

import React, { useEffect } from "react";
import { View } from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";
import { Text } from "@/components/ui/Text";
import { componentLayout, timingsNamed } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";

// The arc a spinner shows, as a share of the circle.
const SPIN_ARC = 0.28;
const RADIUS = 17;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export interface AttachmentRingProps {
  // 0..1, or undefined when the work cannot report it.
  progress?: number;
}

export function AttachmentRing({ progress }: AttachmentRingProps): React.ReactElement {
  const colors = useThemeColors();
  const { ringSize, ringStroke, ringTrackOpacity } = componentLayout.attachStrip;
  const isDeterminate = progress !== undefined;
  const rotation = useSharedValue<number>(0);
  useEffect(() => {
    if (isDeterminate) {
      cancelAnimation(rotation);
      rotation.value = 0;
      return;
    }
    rotation.value = withRepeat(withTiming(360, { duration: timingsNamed.spinnerRotation, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(rotation);
  }, [isDeterminate, rotation]);
  const spinStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.value}deg` }] }));
  const share = isDeterminate ? Math.min(1, Math.max(0, progress)) : SPIN_ARC;
  return (
    <View style={{ width: ringSize, height: ringSize }}>
      <View className="absolute inset-0" style={{ opacity: ringTrackOpacity }}>
        <Svg width={ringSize} height={ringSize} viewBox="0 0 40 40" fill="none">
          <Circle cx={20} cy={20} r={RADIUS} stroke={colors.primaryForeground} strokeWidth={ringStroke} />
        </Svg>
      </View>
      <Animated.View className="absolute inset-0" style={spinStyle}>
        <Svg width={ringSize} height={ringSize} viewBox="0 0 40 40" fill="none">
          <Circle
            cx={20}
            cy={20}
            r={RADIUS}
            stroke={colors.primaryForeground}
            strokeWidth={ringStroke}
            strokeLinecap="round"
            strokeDasharray={`${share * CIRCUMFERENCE} ${CIRCUMFERENCE}`}
            rotation={-90}
            origin="20, 20"
          />
        </Svg>
      </Animated.View>
      {isDeterminate ? (
        <View className="absolute inset-0 items-center justify-center">
          <Text variant="caption2" weight="semibold" style={{ color: colors.primaryForeground }}>
            {`${Math.round(share * 100)}%`}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
