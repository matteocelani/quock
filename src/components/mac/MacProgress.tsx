// How far a download is: a bar in its own row, or a ring where there is only a glyph's room.

import React from "react";
import { View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { macProgress } from "@/lib/design/tokens/components/mac";
import { useDevice } from "@/lib/device/DeviceProvider";
import { useThemeColors } from "@/lib/theme/ThemeContext";

export interface MacProgressProps {
  // 0 to 1.
  fraction: number;
  accessibilityLabel: string;
  isPaused?: boolean;
}

function toPercent(fraction: number): number {
  return Math.round(Math.min(1, Math.max(0, fraction)) * 100);
}

export function MacProgressBar({ fraction, accessibilityLabel, isPaused = false }: MacProgressProps): React.ReactElement {
  const { column } = useDevice();
  // In a narrow window it makes room for the words beside it.
  const width = column.width < macProgress.wideFrom ? macProgress.narrowWidth : macProgress.width;
  const colors = useThemeColors();
  const percent = toPercent(fraction);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: percent }}
      className="overflow-hidden rounded-full bg-fill-secondary"
      style={{ width, height: macProgress.height }}
    >
      <View
        className="h-full rounded-full"
        style={{ width: `${percent}%`, backgroundColor: isPaused ? colors.labelTertiary : colors.primary }}
      />
    </View>
  );
}

export function MacProgressRing({ fraction, accessibilityLabel, isPaused = false }: MacProgressProps): React.ReactElement {
  const colors = useThemeColors();
  const percent = toPercent(fraction);
  const centre = macProgress.ring / 2;
  const radius = centre - macProgress.ringStroke / 2;
  const length = 2 * Math.PI * radius;
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: percent }}
    >
      <Svg width={macProgress.ring} height={macProgress.ring}>
        <Circle
          cx={centre}
          cy={centre}
          r={radius}
          stroke={colors.fillSecondary}
          strokeWidth={macProgress.ringStroke}
          fill="none"
        />
        <Circle
          cx={centre}
          cy={centre}
          r={radius}
          stroke={isPaused ? colors.labelTertiary : colors.primary}
          strokeWidth={macProgress.ringStroke}
          strokeLinecap="round"
          strokeDasharray={[length, length]}
          strokeDashoffset={length * (1 - percent / 100)}
          transform={`rotate(-90 ${centre} ${centre})`}
          fill="none"
        />
      </Svg>
    </View>
  );
}
