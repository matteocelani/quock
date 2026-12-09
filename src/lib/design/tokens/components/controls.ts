import { iconSize } from "@/lib/design/tokens/foundation";

// Numeric control heights preserve exact points; Tailwind h-* tiers remain rem-derived.
export const button = {
  heightLarge: 50,
  heightNav: 44,
  heightMedium: 34,
  largePaddingX: 20,
  navPaddingX: 18,
  mediumPaddingX: 14,
  gap: 6,
  iconLarge: iconSize.lg,
  iconMedium: 15,
  spinnerLarge: 20,
  // A wrapping accessibility label keeps this corner instead of a pill.
  ax: { minHeight: 56, padY: 12, wrapRadius: 28 },
} as const;

export const toggleSwitch = {
  trackWidth: 51,
  trackHeight: 31,
  knobWidth: 27,
  knobHeight: 27,
  inset: 2,
  // Press-state width growth is anchored to the active edge.
  knobStretch: 6,
} as const;

export const segmentedControl = {
  height: 36,
  inset: 3,
  countGap: 6,
  // A long label never touches the selected pill's edge.
  optionPaddingX: 6,
  // Accessibility labels cap at AX3's 24pt.
  ax: { height: 52, inset: 4, maxTextScale: 1.6 },
} as const;

export const pillToggle = {
  height: 32,
  padLeftOn: 7,
  padLeftOff: 9,
  padRight: 12,
  gap: 6,
  glyphDisc: 20,
  // Accessibility labels cap at AX3's 24pt.
  large: {
    height: 44,
    padLeftOn: 8,
    padLeftOff: 12,
    padRight: 16,
    gap: 8,
    glyphDisc: 28,
    glyph: 19,
    maxTextScale: 1.6,
  },
} as const;

export const tag = {
  regular: { height: 20, padX: 6, radius: 6 },
  large: { height: 34, padX: 9, radius: 9 },
} as const;

export const iconButton = {
  // Between iconSize.xl and 2xl for a 44pt target.
  defaultIconSize: iconSize.orb,
  // Diameter per size tier, and the diameter and glyph growth at accessibility text sizes.
  circle: {
    sm: { size: 32, ax: { size: 44, glyphGrow: 4 } },
    md: { size: 40, ax: { size: 52, glyphGrow: 6 } },
    lg: { size: 44, ax: { size: 44, glyphGrow: 0 } },
    glyph: iconSize.lg,
  },
} as const;

// Shared by the chats drawer and the model picker.
export const searchField = {
  height: 40,
  padLeft: 14,
  padRight: 6,
  padRightClear: 10,
  gap: 8,
  icon: iconSize.lg,
  disabledOpacity: 0.55,
  ax: { height: 56, padX: 16, gap: 10, icon: 26 },
} as const;

// Component-specific recipes, not semantic surfaces.
export const glassOrb = {
  tint: {
    light: {
      clear: "rgba(255,255,255,0.65)",
      regular: "rgba(255,255,255,0.90)",
      thick: "#FFFFFF",
    },
    dark: {
      clear: "rgba(58,58,60,0.65)",
      regular: "rgba(58,58,60,0.85)",
      thick: "#3A3A3C",
    },
  },
  blurIntensity: { clear: 40, regular: 70, thick: 95 },
} as const;

export const glassBar = {
  radius: 999,
  height: 46,
  // A pressed action's chip never touches the rim.
  padX: 4,
  padY: 1,
  actionPadX: 12,
  actionRadius: 999,
  dividerInsetY: 12,
  // iOS leaves the menu's source visible.
  anchorGap: 8,
  pageWidth: 38,
  pageIcon: 17,
  // The menu reads through more than the orb, hence 0.70 against the orb's 0.90.
  tint: {
    light: "rgba(255,255,255,0.70)",
    dark: "rgba(58,58,60,0.70)",
  },
} as const;

// One intensity for every iOS 27 Scroll Edge Effect: header, composer and drawer panel.
export const scrollEdgeBlur = { intensity: 60, bottomFade: 150 } as const;

// A wider highlight becomes a wash that nobody notices crossing.
export const shimmerText = { bandWidth: 0.3 } as const;
