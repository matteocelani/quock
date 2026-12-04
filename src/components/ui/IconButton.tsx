// Icon-only 44pt tap target (Apple HIG minimum) — accepts any Lucide-compatible icon. The circle variant draws the
// design's round solid-fill control (close and back inside sheets and pages) and keeps the 44pt target around it.

import clsx from "clsx";
import { type LucideIcon } from "lucide-react-native";
import React from "react";
import { View } from "react-native";
import { useIsLargeText } from "@/lib/hooks/useIsLargeText";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import {
  componentLayout,
  motion,
  size as designSize,
  type DesignColors,
} from "@/lib/design/tokens";
import { Pressable } from "@/components/ui/Pressable";

const CIRCLE = componentLayout.iconButton.circle;

export type IconButtonTone = "default" | "muted" | "danger";
export type IconButtonVariant = "plain" | "circle";
export interface IconButtonProps {
  icon: LucideIcon;
  onPress?: () => void;
  /** Glyph size: 22 plain, 18 in the circle. */
  size?: number;
  strokeWidth?: number;
  /** Defaults to "default" plain and "muted" (secondary label) in the circle. */
  tone?: IconButtonTone;
  variant?: IconButtonVariant;
  /** Circle diameter (32 by default); it grows to 44 at accessibility text sizes. */
  circleSize?: number;
  /** Required for screen-readers and E2E targeting. */
  accessibilityLabel: string;
  className?: string;
  disabled?: boolean;
  testID?: string;
}

function resolveToneColor(tone: IconButtonTone, colors: DesignColors): string {
  if (tone === "muted") return colors.mutedForeground;
  if (tone === "danger") return colors.destructive;
  return colors.foreground;
}

// The circle's drawn diameter, for the blank slot that balances it across a centred title.
export function useIconCircleSize(circleSize: number = CIRCLE.size): number {
  return useIsLargeText() ? Math.max(circleSize, CIRCLE.sizeLarge) : circleSize;
}

export function IconButton({
  icon: IconComponent,
  onPress,
  size,
  strokeWidth,
  tone,
  variant = "plain",
  circleSize = CIRCLE.size,
  accessibilityLabel,
  className,
  disabled,
  testID,
}: IconButtonProps): React.ReactElement {
  const colors = useThemeColors();
  const diameter = useIconCircleSize(circleSize);
  if (variant === "circle") {
    const glyph =
      (size ?? CIRCLE.glyph) +
      (diameter > circleSize ? CIRCLE.glyphGrowLarge : 0);
    return (
      <Pressable
        onPress={onPress}
        disabled={disabled ?? false}
        scale={motion.scalePressTight}
        // The layout box is the circle itself, so it sits on the sheet's content edge; the slop makes up the 44pt target.
        hitSlop={Math.max(0, (designSize.hitTargetMin - diameter) / 2)}
        className={className}
        accessibilityLabel={accessibilityLabel}
        testID={testID}
      >
        <View
          className="items-center justify-center rounded-full bg-fill-tertiary"
          style={{ width: diameter, height: diameter }}
        >
          <IconComponent
            size={glyph}
            color={resolveToneColor(tone ?? "muted", colors)}
            strokeWidth={strokeWidth ?? CIRCLE.stroke}
          />
        </View>
      </Pressable>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled ?? false}
      className={clsx("items-center justify-center rounded-lg", className)}
      // Exact 44pt HIG target — w-11/h-11 render 38.5px under the 14px rem.
      style={{ width: designSize.hitTargetMin, height: designSize.hitTargetMin }}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
    >
      <IconComponent
        size={size ?? componentLayout.iconButton.defaultIconSize}
        color={resolveToneColor(tone ?? "default", colors)}
        {...(strokeWidth === undefined ? {} : { strokeWidth })}
      />
    </Pressable>
  );
}
