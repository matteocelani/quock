// A plain-style stand-in for GlassOrb at rest, for a surface that paints before ThemeProvider (the launch outline): the
// recipe's tint and ring on every iOS, 26+ included where GlassOrb draws the system glass, and the solid orb on Android.

import type { ViewStyle } from "react-native";
import { isIOS } from "@/lib/device/platform";
import {
  boxShadow,
  componentLayout,
  darkColors,
  lightColors,
  shadow,
  type DesignColors,
} from "@/lib/design/tokens";

// Android's solid orb: dimezis blur and inset box-shadows misrender there, and elevation needs an opaque base.
export function solidOrbStyle(colors: DesignColors): ViewStyle {
  return {
    shadowColor: colors.shadow,
    shadowOpacity: shadow.orb.opacity,
    shadowRadius: shadow.orb.radius,
    shadowOffset: { width: 0, height: shadow.orb.offsetY },
    elevation: shadow.orb.elevation,
    backgroundColor: colors.card,
  };
}

// Mode comes in as an argument: the caller paints before ThemeProvider, so no theme hook can answer it.
export function glassRestingStyle(mode: "light" | "dark"): ViewStyle {
  if (!isIOS()) return solidOrbStyle(mode === "dark" ? darkColors : lightColors);
  const glass = boxShadow.glass[mode];
  return {
    backgroundColor: componentLayout.glassOrb.tint[mode].regular,
    boxShadow: `${glass.ring}, ${glass.highlight}`,
  };
}
