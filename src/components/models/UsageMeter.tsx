// Four rising bars, filled up to the plan-usage tier (Low 1, Medium 2, High 3, Extra High 4).

import React from "react";
import { View } from "react-native";
import { HStack } from "@/components/ui/HStack";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout } from "@/lib/design/tokens";
import { usageLabel, type UsageTier } from "@/modules/models/lib/catalog";

export type UsageMeterSize = "regular" | "large" | "accessibility";

const METERS = componentLayout.modelPicker.usageMeter;

export interface UsageMeterProps {
  tier: UsageTier;
  size?: UsageMeterSize;
}

export function UsageMeter({ tier, size = "regular" }: UsageMeterProps): React.ReactElement {
  const colors = useThemeColors();
  const meter = METERS[size];
  return (
    <HStack
      align="end"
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
    </HStack>
  );
}
