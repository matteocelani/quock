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
  // Held or travelling, the knob swells into a lens this much larger than itself.
  lensScale: 1.55,
} as const;

// A control's moving part turned lens (switch knob, segmented selection): clear with a light rim while held or
// travelling. Dragged, it follows the finger; let go fast enough, it goes the way it was flicked.
export const controlLens = {
  fillAlpha: 0.35,
  rimAlpha: 0.7,
  rimWidth: 1,
  // Further than this from where it is going (0–1 of one step), the part is travelling.
  travelThreshold: 0.08,
  // A finger's own wobble on a tap stays under this, points.
  dragSlop: 10,
  flickSpeed: 0.11,
  flickWindowMs: 80,
  // A trail spanning longer than this is too old to say how the finger left.
  flickMaxSpanMs: 160,
  // Without a flick, the part rests on the side past this share of the way.
  snapAt: 0.5,
} as const;

export const segmentedControl = {
  height: 36,
  inset: 3,
  countGap: 6,
  // A long label never touches the selected pill's edge.
  optionPaddingX: 6,
  // Labels cap at textScaleCap.control.
  ax: { height: 52, inset: 4 },
  // Travelling, the selection swells by these shares of its width and height.
  lensGrow: { width: 0.12, height: 0.35 },
} as const;

export const pillToggle = {
  height: 32,
  padLeftOn: 7,
  padLeftOff: 9,
  padRight: 12,
  gap: 6,
  glyphDisc: 20,
  glyph: iconSize.sm,
  // Labels cap at textScaleCap.control.
  ax: {
    height: 44,
    padLeftOn: 8,
    padLeftOff: 12,
    padRight: 16,
    gap: 8,
    glyphDisc: 28,
    glyph: 19,
  },
} as const;

export const tag = {
  height: 20,
  padX: 6,
  radius: 6,
  ax: { height: 34, padX: 9, radius: 9 },
} as const;

export const iconButton = {
  // Between iconSize.xl and 2xl for a 44pt target.
  defaultIconSize: iconSize.orb,
  // Diameter per size tier; at accessibility text sizes the diameter and the default glyph the tier grows to.
  circle: {
    sm: { size: 32, ax: { size: 44, glyph: iconSize.orb } },
    md: { size: 40, ax: { size: 52, glyph: iconSize["2xl"] } },
    lg: { size: 44, ax: {} },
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
  // The system material has no thicker tier: thick frosts regular in the recipe's thick tone, so text under it fades out.
  systemThickTint: { light: "rgba(255,255,255,0.8)", dark: "rgba(58,58,60,0.8)" },
  // Larger than any orb's half height, so the corners always meet as a pill: the default of both materials.
  pillRadius: 999,
  // A press swells the glass, as the system glass does, by no more than a few points on a wide one.
  press: { scale: 1.08, maxGrowPx: 6 },
  // Hold and drag: the glass follows through a rubber band (small glass from the pressed point, larger glass once the
  // finger is past its edge), stretched along the pull and thinned across it, and swings back like gel.
  pull: {
    smallUntil: 72,
    smallReach: 4,
    smallReachPerPx: 0.15,
    reach: 3,
    reachPerPx: 0.04,
    reachMax: 10,
    resistance: 0.55,
    stretch: 0.5,
    smallStretchMax: 0.2,
    stretchMax: 0.12,
    followMs: 180,
    followPerPxMs: 0.5,
    releaseMs: 500,
    releaseBounce: 0.42,
  },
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
  // A pushed page's frosted nav band (ScrollPage "bar"). Both themes tint with their page, as the chat header's edge
  // does: white or grey glass read as a lighter strip over the grouped page.
  tint: {
    light: "rgba(242,242,247,0.70)",
    dark: "rgba(0,0,0,0.70)",
  },
} as const;

// One intensity for every iOS 27 Scroll Edge Effect: header, composer and drawer panel.
export const scrollEdgeBlur = { intensity: 60, bottomFade: 150 } as const;

// A wider highlight becomes a wash that nobody notices crossing.
export const shimmerText = { bandWidth: 0.3 } as const;
