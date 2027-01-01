// The design's spinner: Lucide's loader-circle arc (stroke 2.2, no track), turning on the UI thread. The Mac has the
// system's ring of spokes, which turns a spoke at a time.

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
import { isMac } from "@/lib/device/idiom";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { size as sizeTokens, strokeWidth, timingsNamed } from "@/lib/design/tokens";

const ARC = "M21 12a9 9 0 1 1-6.219-8.56";
// Lucide's loader, from the top on: the last spoke is the darkest.
const SPOKES = [
  "M12 2v4",
  "m16.2 7.8 2.9-2.9",
  "M18 12h4",
  "m16.2 16.2 2.9 2.9",
  "M12 18v4",
  "m4.9 19.1 2.9-2.9",
  "M2 12h4",
  "m4.9 4.9 2.9 2.9",
] as const;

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
  const hasSpokes = isMac();
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withRepeat(
      withTiming(1, {
        duration: timingsNamed.spinnerRotation,
        easing: hasSpokes ? Easing.steps(SPOKES.length) : Easing.linear,
      }),
      -1,
      false,
    );
    return () => {
      cancelAnimation(progress);
    };
  }, [hasSpokes, progress]);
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
        {(hasSpokes ? SPOKES : [ARC]).map((path, index, paths) => (
          <Path
            key={path}
            d={path}
            stroke={resolvedColor}
            strokeOpacity={(index + 1) / paths.length}
            strokeWidth={hasSpokes ? strokeWidth.bold : strokeWidth.heavy}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        ))}
      </Svg>
    </Animated.View>
  );
}
