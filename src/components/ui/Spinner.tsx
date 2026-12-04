// The design's spinner: Lucide's loader-circle arc (stroke 2.2, no track), turning on the UI thread.

import React, { useEffect } from "react";
import Svg, { Path } from "react-native-svg";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { size as sizeTokens, strokeWidth, timingsNamed } from "@/lib/design/tokens";

export interface SpinnerProps {
  size?: number;
  color?: string;
  testID?: string;
}

export function Spinner({
  size = sizeTokens.spinnerDefault,
  color,
  testID,
}: SpinnerProps): React.ReactElement {
  const colors = useThemeColors();
  const resolvedColor = color ?? colors.foreground;
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withRepeat(
      withTiming(1, {
        duration: timingsNamed.spinnerRotation,
        easing: Easing.linear,
      }),
      -1,
      false,
    );
    return () => {
      cancelAnimation(progress);
    };
  }, [progress]);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${progress.value * 360}deg` }],
  }));
  return (
    <Animated.View
      testID={testID}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ width: size, height: size }, animatedStyle]}
    >
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path
          d="M21 12a9 9 0 1 1-6.219-8.56"
          stroke={resolvedColor}
          strokeWidth={strokeWidth.heavy}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </Svg>
    </Animated.View>
  );
}
