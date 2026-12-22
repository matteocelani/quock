// GlassOrb drawn by the OS's own Liquid Glass (iOS 26+): refraction, shadow, rim light and the press response come from
// the system, so none of the recipe's layers apply. GlassOrb picks it; nothing else renders it directly.

import React from "react";
import { Pressable as RNPressable, View, type ViewStyle } from "react-native";
import type { GlassOrbProps } from "@/components/ui/glassOrbProps";
import { NativeGlassSurface } from "@/lib/native/NativeGlass";
import { componentLayout, opacity } from "@/lib/design/tokens";
import { useTheme } from "@/lib/theme/ThemeContext";

export const SystemGlassOrb = React.memo(function SystemGlassOrb({
  children,
  variant = "regular",
  isInteractive = false,
  isDisabled = false,
  tintColor,
  borderRadius = componentLayout.glassOrb.pillRadius,
  className,
  style,
  onPress,
  accessibilityLabel,
  accessibilityRole,
  accessibilityShowsLargeContentViewer,
  accessibilityLargeContentTitle,
  testID,
}: GlassOrbProps): React.ReactElement | null {
  const { resolved } = useTheme();
  if (NativeGlassSurface === null) return null;
  const glassTint =
    tintColor ?? (variant === "thick" ? componentLayout.glassOrb.systemThickTint[resolved] : undefined);
  // The material clips nothing itself, so a row's press tint stops at the rim here. A disabled orb dims what it holds,
  // never the glass: material under a see-through ancestor does not draw reliably.
  const clipStyle: ViewStyle = {
    borderRadius,
    ...(isDisabled ? { opacity: opacity.disabledIcon } : {}),
  };
  const accessibility = {
    accessibilityLabel,
    accessibilityState: { disabled: isDisabled },
    accessibilityShowsLargeContentViewer,
    accessibilityLargeContentTitle,
    testID,
  };
  return (
    <View style={style} className={className}>
      <NativeGlassSurface
        variant={variant === "clear" ? "clear" : "regular"}
        isInteractive={isInteractive && !isDisabled}
        glassTint={glassTint}
        cornerRadius={borderRadius}
        style={{ borderRadius }}
      >
        {isInteractive && onPress !== undefined ? (
          <RNPressable
            onPress={isDisabled ? undefined : onPress}
            accessibilityRole={accessibilityRole ?? "button"}
            className="overflow-hidden"
            style={clipStyle}
            {...accessibility}
          >
            {children}
          </RNPressable>
        ) : (
          <View
            accessibilityRole={accessibilityRole}
            className="overflow-hidden"
            style={clipStyle}
            {...accessibility}
          >
            {children}
          </View>
        )}
      </NativeGlassSurface>
    </View>
  );
});
