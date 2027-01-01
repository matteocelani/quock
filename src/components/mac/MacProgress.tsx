// How far a download is, as a bar in its own row.

import React from "react";
import { View } from "react-native";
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
