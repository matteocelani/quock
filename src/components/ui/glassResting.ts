// GlassOrb's material at rest as a plain style, for a surface that paints before ThemeProvider (the launch outline) and
// so cannot render GlassOrb, yet must draw what GlassOrb would on this platform.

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
