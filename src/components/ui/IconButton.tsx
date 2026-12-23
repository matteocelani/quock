// Icon-only 44pt tap target (Apple HIG minimum) — accepts any Lucide-compatible icon. The circle variant draws the
// design's round solid-fill control (close and back inside sheets and pages) and keeps the 44pt target around it.

import clsx from "clsx";
import { type LucideIcon } from "lucide-react-native";
import React from "react";
import { View } from "react-native";
import { Icon, type IconSizeStep, type IconStroke } from "@/components/ui/Icon";
import { Pressable } from "@/components/ui/Pressable";
import type { Size, Tone } from "@/components/ui/vocabulary";
import { useTextScale } from "@/lib/device/textScale";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, iconSize as iconSizes, motion, size as designSize } from "@/lib/design/tokens";

const CIRCLE = componentLayout.iconButton.circle;

export type IconButtonVariant = "plain" | "circle";
export interface IconButtonProps {
  icon: LucideIcon;
  onPress?: () => void;
  /** The circle's tier: sm 32 (close and back in sheets and pages), md 40 (the composer), lg 44 (a floating card). */
  size?: Size;
  /** Glyph: 22 plain, 18 in the circle, unless the frame draws another step. */
  iconSize?: IconSizeStep;
  /** Defaults to heavy in the circle and bold plain. */
  stroke?: IconStroke;
  /** Defaults to "default" plain and "muted" (secondary label) in the circle. */
  tone?: Tone;
  variant?: IconButtonVariant;
  /** A circle over a photo: fill-secondary under a white glyph, since the black behind it does not follow the theme. */
  isOnMedia?: boolean;
  /** Required for screen-readers and E2E targeting. */
  accessibilityLabel: string;
  className?: string;
  isDisabled?: boolean;
  testID?: string;
}

// The circle's drawn diameter, for a sibling drawn to the same size (the composer's send button).
export function useIconCircleSize(size: Size = "sm"): number {
  const tier = CIRCLE[size];
  const ax: { size?: number } = tier.ax;
  return useTextScale().isLarge ? (ax.size ?? tier.size) : tier.size;
}

export function IconButton({
  icon,
  onPress,
  size = "sm",
  iconSize,
  stroke,
  tone,
  variant = "plain",
  isOnMedia = false,
  accessibilityLabel,
  className,
  isDisabled = false,
  testID,
}: IconButtonProps): React.ReactElement {
  const diameter = useIconCircleSize(size);
  const colors = useThemeColors();
  if (variant === "circle") {
    const ax: { glyph?: number } = CIRCLE[size].ax;
    const base = iconSize !== undefined ? iconSizes[iconSize] : CIRCLE.glyph;
    // A frame's own glyph step grows by as much as the tier's default glyph does.
    const glyph = diameter > CIRCLE[size].size && ax.glyph !== undefined ? base + ax.glyph - CIRCLE.glyph : base;
    return (
      <Pressable
        onPress={onPress}
        isDisabled={isDisabled}
        scale={motion.scalePressTight}
        // The layout box is the circle itself, so it sits on the sheet's content edge; the slop makes up the 44pt target.
        hitSlop={Math.max(0, (designSize.hitTargetMin - diameter) / 2)}
        className={className}
        accessibilityLabel={accessibilityLabel}
        testID={testID}
      >
        <View
          className={clsx("items-center justify-center rounded-full", isOnMedia ? "bg-fill-secondary" : "bg-fill-tertiary")}
          style={{ width: diameter, height: diameter }}
        >
          <Icon
            icon={icon}
            size={glyph}
            stroke={stroke ?? "heavy"}
            tone={tone ?? "muted"}
            color={isOnMedia ? colors.primaryForeground : undefined}
          />
        </View>
      </Pressable>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      isDisabled={isDisabled}
      isIconAction
      className={clsx("items-center justify-center rounded-lg", className)}
      // Exact 44pt HIG target — w-11/h-11 render 38.5px under the 14px rem.
      style={{ width: designSize.hitTargetMin, height: designSize.hitTargetMin }}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
    >
      <Icon
        icon={icon}
        size={iconSize ?? componentLayout.iconButton.defaultIconSize}
        stroke={stroke ?? "bold"}
        tone={tone ?? "default"}
      />
    </Pressable>
  );
}
