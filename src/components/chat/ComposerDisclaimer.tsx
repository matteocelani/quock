// The line under the composer on an empty chat. It keeps its room while the keyboard is up, sunk under it with the
// resting pad: taken out once the keyboard had settled, it dropped the card a line.

import React, { useCallback, useEffect, useState } from "react";
import { type LayoutChangeEvent } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { Text } from "@/components/ui/Text";
import { componentLayout } from "@/lib/design/tokens";
import { useKeyboardRise } from "@/lib/device/useKeyboardRise";

const CARD = componentLayout.composerCard;

interface DisclaimerRoom {
  // 0 while the line is not shown.
  height: number;
  measure: (height: number) => void;
}

// The line's own height, which the composer sinks by and the screen above it does not have to clear.
export function useDisclaimerRoom(isShown: boolean, onChange?: (height: number) => void): DisclaimerRoom {
  const [measured, measure] = useState<number>(0);
  const height = isShown ? measured : 0;
  useEffect(() => onChange?.(height), [height, onChange]);
  return { height, measure };
}

export interface ComposerDisclaimerProps {
  // Under the keyboard, where a screen reader must not land.
  isCovered: boolean;
  onHeightChange: (height: number) => void;
}

export function ComposerDisclaimer({
  isCovered,
  onHeightChange,
}: ComposerDisclaimerProps): React.ReactElement {
  const { progress, openHeight } = useKeyboardRise();
  // The keyboard is see-through at its corners, so the line fades as it goes under; one below an iPad window covers nothing.
  const fadeStyle = useAnimatedStyle(() => ({ opacity: openHeight.value > 0 ? Math.max(0, 1 - progress.value) : 1 }));
  const handleLayout = useCallback(
    (e: LayoutChangeEvent): void =>
      onHeightChange(Math.round(e.nativeEvent.layout.height)),
    [onHeightChange],
  );
  return (
    <Animated.View
      onLayout={handleLayout}
      accessibilityElementsHidden={isCovered}
      importantForAccessibility={isCovered ? "no-hide-descendants" : "auto"}
      style={[
        {
          paddingTop: CARD.disclaimerGapTop,
          paddingBottom: CARD.disclaimerGapBottom,
        },
        fadeStyle,
      ]}
    >
      <Text variant="footnote" tone="muted" className="text-center">
        Quock can make mistakes. Check important info.
      </Text>
    </Animated.View>
  );
}
