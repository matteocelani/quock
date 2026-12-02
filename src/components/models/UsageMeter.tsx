// Four rising bars, filled up to the plan-usage tier (Low 1, Medium 2, High 3, Extra High 4).

import React from "react";
import { View } from "react-native";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { usageLabel, type UsageTier } from "@/modules/models/lib/catalog";

export type UsageMeterSize = "regular" | "large" | "accessibility";

// Bar width, the gap between bars, their corner radius and heights; the larger two follow Dynamic Type.
const METERS: Record<UsageMeterSize, { width: number; gap: number; radius: number; heights: readonly number[] }> = {
  regular: { width: 3, gap: 1.5, radius: 1, heights: [5, 7, 9, 11] },
  large: { width: 4, gap: 2, radius: 1.5, heights: [7, 10, 13, 16] },
  accessibility: { width: 5, gap: 3, radius: 1.5, heights: [9, 13, 17, 21] },
};

export interface UsageMeterProps {
  tier: UsageTier;
  size?: UsageMeterSize;
}

export function UsageMeter({ tier, size = "regular" }: UsageMeterProps): React.ReactElement {
  const colors = useThemeColors();
  const meter = METERS[size];
  return (
    <View
      className="flex-row items-end"
      style={{ gap: meter.gap }}
      accessible
      accessibilityLabel={usageLabel(tier)}
      testID={`usage-meter-${tier}`}
    >
      {meter.heights.map((height, index) => (
        <View
          key={height}
          style={{
            width: meter.width,
            height,
            borderRadius: meter.radius,
            backgroundColor: index < tier ? colors.labelSecondary : colors.labelTertiary,
          }}
        />
      ))}
    </View>
  );
}
