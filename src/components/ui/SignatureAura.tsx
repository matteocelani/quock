// The Aqua glow behind the bear: light, not paint, so it never carries text or a control.

import React from "react";
import { View } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { componentLayout } from "@/lib/design/tokens";
import { useTheme, useThemeColors } from "@/lib/theme/ThemeContext";

const AURA = componentLayout.emptyState;
const SIZE = AURA.auraSize;

export function SignatureAura(): React.ReactElement {
  const colors = useThemeColors();
  const { resolved } = useTheme();
  const strength = AURA.auraStrength[resolved];
  return (
    <View pointerEvents="none" style={{ position: "absolute", width: SIZE, height: SIZE }}>
      <Svg width={SIZE} height={SIZE}>
        <Defs>
          <RadialGradient id="aura" cx="50%" cy="50%" r="50%">
            {AURA.auraStops.map((stop) => (
              <Stop key={stop.offset} offset={stop.offset} stopColor={colors.signature} stopOpacity={stop.opacity * strength} />
            ))}
          </RadialGradient>
        </Defs>
        <Rect width={SIZE} height={SIZE} fill="url(#aura)" />
      </Svg>
    </View>
  );
}
