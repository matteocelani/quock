// Three signature-ink dots that ripple on a chat row while its reply is still streaming in.

import React, { useEffect } from "react";
import { View } from "react-native";
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useThemeColors } from "@/lib/theme/ThemeContext";

const DOT_COUNT = 3;
const DOT_SIZE = 6;
const CYCLE_MS = 1200;

interface DotProps {
  phase: SharedValue<number>;
  index: number;
  color: string;
}

function Dot({ phase, index, color }: DotProps): React.ReactElement {
  const style = useAnimatedStyle(() => {
    "worklet";
    // Each dot trails the one before by a third of the cycle; opacity rises and falls as a triangle wave.
    const t = (phase.value + index / DOT_COUNT) % 1;
    const wave = t < 0.5 ? t * 2 : (1 - t) * 2;
    return { opacity: 0.3 + wave * 0.7 };
  });
  return (
    <Animated.View
      style={[{ width: DOT_SIZE, height: DOT_SIZE, borderRadius: DOT_SIZE / 2, backgroundColor: color }, style]}
    />
  );
}

export function AnsweringDots(): React.ReactElement {
  const colors = useThemeColors();
  const phase = useSharedValue(0);
  useEffect(() => {
    phase.value = withRepeat(withTiming(1, { duration: CYCLE_MS, easing: Easing.linear }), -1, false);
  }, [phase]);
  return (
    <View
      className="flex-row items-center"
      style={{ gap: 3 }}
      accessibilityLabel="Answering"
      testID="chat-row-answering"
    >
      {Array.from({ length: DOT_COUNT }, (_, index) => (
        <Dot key={index} phase={phase} index={index} color={colors.signatureInk} />
      ))}
    </View>
  );
}
