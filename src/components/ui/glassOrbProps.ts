// The props both GlassOrb materials read, apart from the components so the system one and the recipe share them without
// importing each other.

import type React from "react";
import type { AccessibilityRole, ViewStyle } from "react-native";

export type GlassVariant = "clear" | "regular" | "thick";

export interface GlassOrbProps {
  children?: React.ReactNode;
  variant?: GlassVariant;
  /** `contained` shortens the ambient lift so the orb can sit inside a list row without shadowing its neighbours. */
  lift?: "floating" | "contained";
  /** Adds the press-down feedback (scale + brightness boost). Default false. */
  isInteractive?: boolean;
  /** Suppresses the press handler + dims children + flags accessibility. */
  isDisabled?: boolean;
  /** Override the resolved tint with an accent (e.g. send-button blue, destructive red). */
  tintColor?: string;
  /** Corner radius applied to the wrapper. Pill orbs use 999. */
  borderRadius?: number;
  className?: string;
  style?: ViewStyle;
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityRole?: AccessibilityRole;
  // iOS Large Content Viewer: an orb whose glyph does not grow with Dynamic Type shows it enlarged on a long press.
  accessibilityShowsLargeContentViewer?: boolean;
  accessibilityLargeContentTitle?: string;
  testID?: string;
}
