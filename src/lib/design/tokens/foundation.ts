import { withAlpha } from "@/lib/design/color";

// Apple's standard spring/easing curve, exported as a 4-tuple for Reanimated.
export type CubicBezier = readonly [number, number, number, number];
export const spring: CubicBezier = [0.32, 0.72, 0, 1] as const;

// Millisecond durations matching the design system.
export const timings = {
  fast: 120,
  base: 180,
  slow: 240,
} as const;
export type DesignTimings = typeof timings;

// Named behaviours keep fast/base/slow from becoming misleading at call sites.
export const timingsNamed = {
  press: 60,
  focus: 200,
  sheetSlide: 220,
  searchHitFade: 600,
  swipeCloseTail: 260,
  // A fast shimmer cycle reads as stuck in a loop; a slow one reads as working.
  shimmerSweep: 1500,
  // The drawer choreography needs enough time for its page, zoom, veil and icon to be read.
  drawerOpen: 500,
  drawerClose: 420,
  copyFeedback: 1000,
  spinnerRotation: 833,
  // Longer than drawerClose: a chat picked in the drawer opens behind its slide with no spinner.
  routeSpinnerDefer: 450,
  answeringCycle: 1200,
  sheetCloseTail: 350,
  // What a control shows changing (send to stop): the new face rises in over this long.
  swapIn: 380,
} as const;
export type DesignTimingsNamed = typeof timingsNamed;

// Lucide glyph sizes are numeric props, not Tailwind classes.
export const iconSize = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 18,
  xl: 20,
  "2xl": 24,
  "3xl": 28,
  orb: 22,
} as const;
export type DesignIconSize = typeof iconSize;

export const strokeWidth = {
  medium: 1.8,
  // The settings frames draw row and menu glyphs at 1.9.
  row: 1.9,
  bold: 2,
  heavy: 2.2,
  max: 2.4,
  strong: 2.6,
} as const;
export type DesignStrokeWidth = typeof strokeWidth;

// Lucide and Reanimated do not accept Tailwind opacity utilities.
export const opacity = {
  pressBrightnessBoost: 0.08,
  pressTintMax: 0.1,
  // Two disabled tiers: a control (a button, a switch, a header action) as the frames draw it, ~44%; an icon action
  // (a reply action, the version pager, a glass orb) at DESIGN.md's 28%.
  disabled: 0.45,
  disabledIcon: 0.28,
  pillToggleWash: 0.12,
  dropHalo: 0.14,
  actionIdle: 0.72,
  promiseWash: 0.14,
  hueWash: 0.15,
} as const;
export type DesignOpacity = typeof opacity;

// MaskedView and SVG masks read alpha, so these mean show and hide rather than palette colors.
export const maskPaint = { opaque: "#000000", clear: "rgba(0,0,0,0)" } as const;

// NativeWind has no z-index utility past z-50, so layers flow through numeric styles.
export const zLayer = {
  composer: 20,
  // The scroll-to-latest orb, over the composer it floats above.
  composerOrb: 21,
  header: 30,
  menu: 40,
  drawer: 45,
  // The chats panel, over its own scrim (drawer).
  drawerPanel: 46,
  toast: 50,
  dialog: 10000,
} as const;
export type DesignZLayer = typeof zLayer;

export const motion = {
  scalePressDefault: 0.97,
  scalePressTight: 0.92,
  scalePressXTight: 0.9,
  swipeFriction: 2,
  swipeRightThreshold: 40,
  // Keeps the Switch thumb inside its track throughout the spring.
  thumbOvershoot: 0.05,
  scaleDialogFrom: 0.94,
  // How far below its place a swapped-in face starts, points.
  swapRise: 4,
} as const;
export type DesignMotion = typeof motion;

// Numeric hit targets and surface dimensions consumed by primitive props.
export const size = {
  hitTargetMin: 44,
  avatarDefault: 36,
  settingsAvatar: 88,
  spinnerDefault: 18,
  // What an iPhone gives a card, kept on regular width by the ones that do not grow with the window.
  phoneCard: 370,
} as const;
export type DesignSize = typeof size;

// The closed gap scale of Stack and HStack, on the iOS 2pt grid: a gap off it is a design question, not a new step.
export const space = {
  0: 0,
  2: 2,
  4: 4,
  6: 6,
  8: 8,
  10: 10,
  12: 12,
  14: 14,
  16: 16,
  20: 20,
  24: 24,
  28: 28,
} as const;
export type SpaceStep = keyof typeof space;

// Named Dynamic Type caps (maxFontSizeMultiplier), so a call site never writes the multiplier itself.
export const textScaleCap = {
  // Large Title stops at 60pt, as iOS's does at AX5.
  largeTitle: 1.76,
  // models · settings
  // A pushed page's nav title and its Save keep near their size at AX sizes, as the Settings AX3 frame draws them.
  navTitle: 1.3,
  // The profile name grows to 40pt at most (28 × 1.43), so it stays on one line in the Settings AX3 frame.
  profileName: 1.43,
  // The model sheet's title stops at 28pt in the Model AX3 frame.
  modelSheetTitle: 28 / 17,
  // Menus and the edit bar stop at twice their size; past it the menu widens toward the display instead.
  menu: 2,
  // A segmented control's and a composer toggle's labels stop at AX3's 24pt (subhead × 1.6); the model filters' at 19pt.
  control: 1.6,
  // chat
  // The search field's cap (31pt, as iOS caps its bars); its Cancel stops with it.
  searchField: 1.8235,
  // A glyph-sized badge, or the profile disc's initials, keeps its size inside its fixed disc.
  badge: 1,
} as const;
export type TextScaleCap = keyof typeof textScaleCap;

// Shared surface radii stay semantic; equal measurements elsewhere remain component-owned.
export const radius = {
  field: 14,
  card: 22,
  sheet: 34,
} as const;

// NativeWind has no React Native shadow utility map, so recipes flow through numeric styles.
export const shadow = {
  thumb: { opacity: 0.15, radius: 2, offsetY: 2, elevation: 2 },
  orb: { opacity: 0.1, radius: 8, offsetY: 3, elevation: 3 },
} as const;
export type DesignShadows = typeof shadow;
export type DesignShadowRecipe = DesignShadows[keyof DesignShadows];

// Fabric paints inset shadows under children: ring sits on the unclipped wrapper and highlight on a clipped overlay.
export const boxShadow = {
  glass: {
    light: {
      ring: "0 0 0 0.5px #ebebeb, 0 8px 24px rgba(0,0,0,0.12)",
      highlight:
        "inset 0 1px 1px rgba(255,255,255,0.55), inset 0 -1px 1px rgba(255,255,255,0.2)",
    },
    dark: {
      // A light rim reads as a bright outline on the black page, so Dark draws no hairline.
      ring: "0 8px 24px rgba(0,0,0,0.4)",
      highlight:
        "inset 0 1px 1px rgba(255,255,255,0.18), inset 0 -1px 1px rgba(255,255,255,0.06)",
    },
  },
  pageEdge: {
    light: "-6px 0 18px rgba(0,0,0,0.06)",
    dark: "-6px 0 18px rgba(0,0,0,0.5)",
  },
  // Contained glass has less air around it, so the ambient lift must not spill onto neighbouring rows.
  glassContained: {
    light: {
      ring: "0 0 0 0.5px #ebebeb, 0 1px 4px rgba(0,0,0,0.08)",
      highlight:
        "inset 0 1px 1px rgba(255,255,255,0.55), inset 0 -1px 1px rgba(255,255,255,0.2)",
    },
    dark: {
      ring: "0 1px 4px rgba(0,0,0,0.25)",
      highlight:
        "inset 0 1px 1px rgba(255,255,255,0.18), inset 0 -1px 1px rgba(255,255,255,0.06)",
    },
  },
  // The kit's sub-pixel sheet side speculars are omitted because they read as noise at card scale.
  sheet: {
    light: "0 0 0 0.5px #dbdbdb, 0 8px 48px rgba(0,0,0,0.25)",
    dark: "0 0 0 0.5px rgba(255,255,255,0.15), 0 8px 48px rgba(0,0,0,0.5)",
  },
  control: "0 2px 6px rgba(0,0,0,0.08)",
  composerCard: "0 6px 24px rgba(0,0,0,0.08)",
  // A drop target's halo takes the accent of the theme, so the recipe is built at the call site; the ring width stays
  // with the component that draws it.
  dropHalo: (accent: string, ring: number): string => `0 0 0 ${ring}px ${withAlpha(accent, opacity.dropHalo)}`,
  attachStrip: "0 8px 24px rgba(0,0,0,0.1)",
  attachRemove: "0 0 0 0.5px rgba(0,0,0,0.06), 0 1px 3px rgba(0,0,0,0.14)",
  actionSheet: "0 8px 32px rgba(0,0,0,0.18)",
  fileTile: "0 1px 2px rgba(0,0,0,0.06)",
  drawerRowOn: "0 1px 3px rgba(0,0,0,0.06)",
  liftedRow: "0 12px 32px rgba(0,0,0,0.18)",
  stateTile: "0 12px 30px rgba(0,0,0,0.1)",
  profileAvatar: "0 8px 24px rgba(0,0,0,0.07)",
  liftedChip: "0 10px 30px rgba(0,0,0,0.18)",
  // The web glow's 50px tier was rasterised only to be masked away; its inset half is invisible over white text.
  excerptRim: [
    "0 0 0 1px rgba(245,218,163,1)",
    "0 0 1px rgba(245,218,163,0.6)",
    "0 0 3px rgba(245,218,163,0.5)",
    "0 0 6px rgba(245,218,163,0.4)",
    "0 0 15px rgba(245,218,163,0.3)",
    "0 0 24px 2px rgba(245,218,163,0.2)",
  ].join(", "),
} as const;
export type DesignBoxShadow = typeof boxShadow;
export type DesignBoxShadowGlass = DesignBoxShadow["glass"]["light"];
