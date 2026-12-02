// The Aqua glow behind the bear: light, not paint, so it never carries text or a control.

import React from "react";
import { View } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { componentLayout } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";

const SIZE = componentLayout.emptyState.auraSize;

export function SignatureAura(): React.ReactElement {
  const colors = useThemeColors();
  return (
    <View pointerEvents="none" style={{ position: "absolute", width: SIZE, height: SIZE }}>
      <Svg width={SIZE} height={SIZE}>
        <Defs>
          <RadialGradient id="aura" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={colors.signature} stopOpacity={componentLayout.emptyState.auraOpacity} />
            <Stop offset="1" stopColor={colors.signature} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={SIZE} height={SIZE} fill="url(#aura)" />
      </Svg>
    </View>
  );
}
