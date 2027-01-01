// Four rising bars, filled up to the plan-usage tier (Low 1, Medium 2, High 3, Extra High 4).

import React from "react";
import { View } from "react-native";
import { HStack } from "@/components/ui/HStack";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, opacity } from "@/lib/design/tokens";
import { isMac } from "@/lib/device/idiom";
import { useTextScale } from "@/lib/device/textScale";
import { usageLabel, type UsageTier } from "@/modules/models/lib/catalog";

export type UsageMeterSize = "sm" | "md";

const METERS = componentLayout.modelPicker.usageMeter;

export interface UsageMeterProps {
  tier: UsageTier;
  size?: UsageMeterSize;
  // On a row filled with the accent: every bar in this ink, the empty ones fainter.
  ink?: string;
}

export function UsageMeter({ tier, size = "sm", ink }: UsageMeterProps): React.ReactElement {
  const colors = useThemeColors();
  const { isLarge } = useTextScale();
  const base = METERS[size];
  const meter = isLarge && "ax" in base ? { ...base, ...base.ax } : base;
  const empty = isMac() ? colors.fillSecondary : colors.labelTertiary;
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
            backgroundColor: ink ?? (index < tier ? colors.labelSecondary : empty),
            ...(ink === undefined || index < tier ? {} : { opacity: opacity.disabled }),
          }}
        />
      ))}
    </HStack>
  );
}
