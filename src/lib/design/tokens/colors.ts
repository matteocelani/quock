// Colors live in colors.cjs so tailwind.config.js shares the same source.
import brandColors from "@/lib/design/colors.cjs";

export interface SyntaxColors {
  keyword: string;
  string: string;
  comment: string;
  number: string;
  type: string;
  function: string;
  punctuation: string;
  plain: string;
}

export interface DesignColors {
  // Shadcn-style semantic layer — consumed by every component.
  background: string;
  foreground: string;
  card: string;
  cardForeground: string;
  popover: string;
  popoverForeground: string;
  primary: string;
  primaryForeground: string;
  secondary: string;
  secondaryForeground: string;
  muted: string;
  mutedForeground: string;
  accent: string;
  accentForeground: string;
  destructive: string;
  destructiveForeground: string;
  destructiveSoft: string;
  border: string;
  input: string;
  ring: string;
  // iOS 27 label ramp — translucent below `label` so text blends with any surface.
  label: string;
  labelSecondary: string;
  labelTertiary: string;
  // iOS 27 separators — translucent hairline + opaque variant for layered content.
  separator: string;
  separatorOpaque: string;
  // iOS 27 system fills — solid control washes inside surfaces (never glass). Quaternary is the faintest tier, for
  // large-area structural washes (Markdown table header band).
  fillSecondary: string;
  fillTertiary: string;
  fillQuaternary: string;
  // Apple HIG system colors — status / charts only.
  red: string;
  orange: string;
  yellow: string;
  green: string;
  mint: string;
  teal: string;
  cyan: string;
  blue: string;
  indigo: string;
  purple: string;
  pink: string;
  brown: string;
  // Apple HIG system grays.
  gray: string;
  gray2: string;
  gray3: string;
  gray4: string;
  gray5: string;
  gray6: string;
  // Utility.
  scrim: string;
  scrimSheet: string;
  // Heavier in dark: the surface is already black, so the wash actually dims the text standing on it.
  scrimPage: string;
  // Excerpt menu dim and the ported BorderGlow rim palette, that effect only.
  scrimExcerpt: string;
  excerptRimMesh: readonly string[];
  shadow: string;
  // Theme-stable neutrals — iOS UISwitch thumb stays white on both themes.
  thumbFill: string;
  // White light / systemGray2 dark, the iOS selected-segment fill.
  segmentedSelected: string;
  // Switch ON track — iOS system toggle green as a semantic control key.
  toggleOn: string;
  // Raised layers: page roles in light, iOS elevated backgrounds in dark.
  surfaceRaised: string;
  surfaceRaisedCard: string;
  surfaceRaisedTile: string;
  // The bear's aura and live marks. Never on text or controls.
  signature: string;
  signatureInk: string;
  // Opaque swipe-action fills and the glyph colour that sits on every action, Delete included.
  actionPin: string;
  actionNeutral: string;
  actionForeground: string;
  // The Mac window (design/v2/mac.css draws with them).
  macContent: string;
  macSidebar: string;
  macComposer: string;
  macWindow: string;
  macGroup: string;
  macSelection: string;
  macHover: string;
  macRowAlt: string;
  // Read via useThemeColors().syntax: the static light palette is invisible on the dark code surface.
  syntax: SyntaxColors;
}

// Both palettes are exposed so ThemeProvider can pick at runtime.
// design: 00-components.html#Components · Foundations
export const lightColors: DesignColors = brandColors.__light;
export const darkColors: DesignColors = brandColors.__dark;
