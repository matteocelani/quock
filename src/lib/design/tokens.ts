// Design tokens. Colors live in `./colors.cjs` so `tailwind.config.js` shares the source.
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
  // iOS 27 system fills — solid control washes inside surfaces (never glass). Quaternary = faintest tier, for large-area structural washes (Markdown table header band).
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
  // Wash over the page that has not arrived yet, cleared as it lands. Heavier in dark: the surface there is already
  // black, so what the wash actually dims is the text standing on it.
  scrimPage: string;
  // Excerpt menu dim (lighter than a sheet: it blurs too) and the ported BorderGlow rim palette, that effect only.
  scrimExcerpt: string;
  excerptRimMesh: readonly string[];
  shadow: string;
  // Theme-stable neutrals — iOS UISwitch thumb stays white on both themes.
  thumbFill: string;
  // SegmentedControl selected-option pill — white light / systemGray2 dark (iOS-real selected-segment fill).
  segmentedSelected: string;
  // Switch ON track — iOS system toggle green as a semantic control key.
  toggleOn: string;
  // Raised layers (sheets, drawer, dialogs): page roles in light, iOS elevated backgrounds in dark.
  surfaceRaised: string;
  surfaceRaisedCard: string;
  surfaceRaisedTile: string;
  // Signature (Aqua Splash): the bear's aura and glow, and its ink for live marks. Never on text or controls.
  signature: string;
  signatureInk: string;
  // Opaque swipe-action fills (Pin, Rename) and the glyph colour that sits on every action, Delete included.
  actionPin: string;
  actionNeutral: string;
  actionForeground: string;
  // Code syntax, per-theme; read via `useThemeColors().syntax`, never a static import (the static light palette is invisible on the dark code surface).
  syntax: SyntaxColors;
}
// Both palettes exposed to the ThemeProvider so it can pick at runtime.
// design: 00-components.html#Components · Foundations
export const lightColors: DesignColors = brandColors.__light;
export const darkColors: DesignColors = brandColors.__dark;
// Apple's standard spring/easing curve, exported as a 4-tuple for Reanimated.
export type CubicBezier = readonly [number, number, number, number];
export const spring: CubicBezier = [0.32, 0.72, 0, 1] as const;
// Millisecond durations matching the design system.
export interface DesignTimings {
  fast: number;
  base: number;
  slow: number;
  page: number;
}

export const timings: DesignTimings = {
  fast: 120,
  base: 180,
  slow: 240,
  page: 320,
};
// Named-behaviour timings (ms) — bound to a specific animation where `fast/base/slow` would be misleading.
export interface DesignTimingsNamed {
  press: number; // 60   — Button + ListRow press tint fade-in
  trailingFade: number; // 140  — ListRow trailing meta fade during swipe
  focus: number; // 200  — TextField focus-border crossfade
  sheetSlide: number; // 220  — Sheet enter / exit slide
  searchHitFade: number; // 600 — the wash behind an opened search hit fades out
  swipeCloseTail: number; // 260  — ChatRow rename/delete: wait for ReanimatedSwipeable close before opening the dialog
  shimmerSweep: number; // 1500 — one pass of the light across a label. Slower than a spinner on purpose: a fast cycle
  // reads as "stuck in a loop", a slow one as "working".
  drawerOpen: number; // 500  — drawer reveal on tap. Long enough that the choreography (page, zoom, veil, icon) can
  // actually be read: under ~400 the eye registers the end state and misses the transition entirely.
  drawerClose: number; // 420  — dismiss on tap, still shorter than arriving so leaving feels lighter
  copyFeedback: number; // 1000 — CodeBlock copy checkmark linger
  spinnerRotation: number; // 833  — iOS UIActivityIndicator cadence (~1.2 rps)
  routeSpinnerDefer: number; // 250 — wait before showing route spinner
  answeringCycle: number; // 1200 — one ripple across the three dots of a chat still answering
  sheetCloseTail: number; // 350  — iOS Modal dismiss safety pad
}
export const timingsNamed: DesignTimingsNamed = {
  press: 60,
  trailingFade: 140,
  focus: 200,
  sheetSlide: 220,
  searchHitFade: 600,
  swipeCloseTail: 260,
  shimmerSweep: 1500,
  drawerOpen: 500,
  drawerClose: 420,
  copyFeedback: 1000,
  spinnerRotation: 833,
  routeSpinnerDefer: 250,
  answeringCycle: 1200,
  sheetCloseTail: 350,
};
// Lucide glyph sizes — consumed as `size` prop (number), not Tailwind classes.
export interface DesignIconSize {
  "2xs": number;
  xs: number;
  sm: number;
  md: number;
  lg: number;
  xl: number;
  "2xl": number;
  "3xl": number;
  orb: number; // 22 — the glyph in a header orb and a composer button
}
export const iconSize: DesignIconSize = {
  "2xs": 10,
  xs: 12,
  sm: 14,
  md: 16,
  lg: 18,
  xl: 20,
  "2xl": 24,
  "3xl": 28,
  orb: 22,
};
// Lucide stroke widths — thin (metadata) / regular (affordance) / bold (high-emphasis).
export interface DesignStrokeWidth {
  thin: number;
  regular: number;
  medium: number;
  bold: number;
  heavy: number;
  max: number; // 2.4 — chevrons and arrows beside text, send glyph
  strong: number; // 2.6 — the remove x on an attachment, small and firm
}
export const strokeWidth: DesignStrokeWidth = {
  thin: 1.4,
  regular: 1.6,
  medium: 1.8,
  bold: 2,
  heavy: 2.2,
  max: 2.4,
  strong: 2.6,
};
// Opacity tiers — Lucide and Reanimated don't accept Tailwind utilities, so values flow through here.
export interface DesignOpacity {
  pressBrightnessBoost: number; // 0.08 — GlassOrb press-in white wash
  pressTintMax: number; // 0.10 — Button press-tint overlay clamp
  midpoint: number; // 0.4  — chip reveal curve midpoint, opacity ramp
  disabled: number; // 0.4  — disabled state dim across interactive primitives
  pressDisabled: number; // 0.45 — Pressable disabled dim (slightly less dim than GlassOrb so chevron icons stay legible)
  half: number; // 0.5  — generic threshold
  tint: number; // 0.8  — accent tint alpha for highlighted orbs/chips
  pillToggleWash: number; // 0.12 — accent wash behind an on Search / Thinking pill
  dropHalo: number; // 0.14 — the accent halo around the composer while an image is dragged over it
  actionIdle: number; // 0.72 — an icon under a message
  actionOff: number; // 0.28 — the same icon while it is unavailable
  promiseWash: number; // 0.14 — tint behind a Consent promise icon
  hueWash: number; // 0.15 — a ListRow's tinted tile: the hue behind a glyph of the same hue (.q-hue)
}
export const opacity: DesignOpacity = {
  pressBrightnessBoost: 0.08,
  pressTintMax: 0.1,
  midpoint: 0.4,
  disabled: 0.4,
  pressDisabled: 0.45,
  half: 0.5,
  tint: 0.8,
  pillToggleWash: 0.12,
  dropHalo: 0.14,
  actionIdle: 0.72,
  actionOff: 0.28,
  promiseWash: 0.14,
  hueWash: 0.15,
};
// Mask paint, not palette: MaskedView and SVG masks read alpha, so these mean "show" and "hide".
export const maskPaint = { opaque: "#000000", clear: "rgba(0,0,0,0)" } as const;
// Z-index layers. NativeWind has no z-index utility past z-50, so layers flow as tokens via `style={{ zIndex }}`.
export interface DesignZLayer {
  composer: number; // 20 — sticky bottom input bar
  header: number; // 30 — sticky top bar
  drawer: number; // 45 — the chats panel and its scrim, over the page's header and composer
  menu: number; // 40 — contextual menu over content; must clear the header and composer orbs, which declare their own zIndex
  toast: number; // 50 — bottom-anchored notification
  dialog: number; // 10000 — confirm dialog, must clear nested modals
}
export const zLayer: DesignZLayer = {
  composer: 20,
  header: 30,
  menu: 40,
  drawer: 45,
  toast: 50,
  dialog: 10000,
};
// Animated-value motion thresholds — small named constants the chat-row swipe + radio indicator + thumb spring reuse.
export interface DesignMotion {
  scaleFrom: number; // 0.5  — chip-row reveal scale-in start
  scaleCheckBase: number; // 0.6  — radio check scale base
  scaleCheckRange: number; // 0.4  — radio check scale travel (0.6 → 1)
  scalePressDefault: number; // 0.97 — Pressable iOS-style press scale
  scalePressFirm: number; // 0.94 — slightly deeper press for sheet open / attach tiles
  scalePressTight: number; // 0.92 — small circular icon buttons (header compose, chat row actions, search clear)
  scalePressXTight: number; // 0.9  — tiny tap targets (attachment chip remove X)
  swipeFriction: number; // 2    — RNGH friction: damped pull
  swipeRightThreshold: number; // 40   — RNGH commit distance
  thumbOvershoot: number; // 0.05 — Switch thumb clamp to keep inside track
  scaleDialogFrom: number; // 0.94 — ConfirmDialog card entrance scale, springs to 1
}
export const motion: DesignMotion = {
  scaleFrom: 0.5,
  scaleCheckBase: 0.6,
  scaleCheckRange: 0.4,
  scalePressDefault: 0.97,
  scalePressFirm: 0.94,
  scalePressTight: 0.92,
  scalePressXTight: 0.9,
  swipeFriction: 2,
  swipeRightThreshold: 40,
  thumbOvershoot: 0.05,
  scaleDialogFrom: 0.94,
};
// Hit-target / surface dimensions consumed as numeric props (Avatar `size`, icon slots, etc.). All in pts.
export interface DesignSize {
  iconHeroBack: number; // 22 — back chevron — between iconSize.xl + 2xl
  iconRowBrand: number; // 17 — brand SVG glyph in settings rows (GitHub, Discord), the size of a row's Lucide glyph
  iconRowBrandX: number; // 15 — the X mark, drawn smaller so its solid weight matches the outlined marks beside it
  iconRowBear: number; // 20 — the bear in the About Quock row tile
  avatarHeader: number; // 28 — avatar size in the chat top bar
  hitTargetMin: number; // 44 — Apple HIG minimum + avatar in profile row + sheet header slot
  segmentedSlot: number; // 208 — segmented control width inside settings row trailing slot ("System" at footnote semibold needs ~53pt of label room per cell)
  avatarDefault: number; // 36 — Avatar primitive default diameter
  settingsAvatar: number; // 88 — profile avatar at the top of Settings
  spinnerDefault: number; // 18 — Spinner primitive default diameter
  actionIconBoxWidth: number; // 36 — icon box under a message (design .q-icon-action)
  actionIconBoxHeight: number; // 32
  actionIconHitSlop: { top: number; bottom: number; left: number; right: number }; // lifts the 36x32 box to 44pt
  versionPagerButtonWidth: number; // 30 — one arrow of the reply pager
  versionPagerHeight: number; // 34
  versionPagerIcon: number; // 15
  versionPagerStroke: number; // 2.4
  versionPagerOffOpacity: number; // 0.35 — the arrow at either end
  versionPagerOffsetLeft: number; // -8 — the pager's first arrow sits flush with the reply text
  versionPagerOffsetVertical: number; // -6 — pulled in so it costs the thread no extra height
  branchBannerHeight: number; // 30 — "Branched from" line at the top of a thread
  branchBannerGap: number; // 5
  branchBannerIcon: number; // 14
}
export const size: DesignSize = {
  iconHeroBack: 22,
  iconRowBrand: 17,
  iconRowBrandX: 15,
  iconRowBear: 20,
  avatarHeader: 28,
  hitTargetMin: 44,
  segmentedSlot: 208,
  avatarDefault: 36,
  settingsAvatar: 88,
  spinnerDefault: 18,
  actionIconBoxWidth: 36,
  actionIconBoxHeight: 32,
  actionIconHitSlop: { top: 6, bottom: 6, left: 4, right: 4 },
  versionPagerButtonWidth: 30,
  versionPagerHeight: 34,
  versionPagerIcon: 15,
  versionPagerStroke: 2.4,
  versionPagerOffOpacity: 0.35,
  versionPagerOffsetLeft: -8,
  versionPagerOffsetVertical: -6,
  branchBannerHeight: 30,
  branchBannerGap: 5,
  branchBannerIcon: 14,
};
// Shadow recipes — three tiers consumed by `style={{ shadow* }}` because NativeWind has no shadow utility map on RN.
export interface DesignShadowRecipe {
  opacity: number;
  radius: number;
  offsetY: number;
  elevation: number;
}
export interface DesignShadows {
  thumb: DesignShadowRecipe; // iOS UISwitch thumb
  dialog: DesignShadowRecipe; // ClearChatsChooser cards + Toast pill lift
  orb: DesignShadowRecipe; // GlassOrb Android solid-fallback lift (iOS lift lives in boxShadow.glass)
}
export const shadow: DesignShadows = {
  thumb: { opacity: 0.15, radius: 2, offsetY: 2, elevation: 2 },
  dialog: { opacity: 0.24, radius: 30, offsetY: 12, elevation: 12 },
  orb: { opacity: 0.1, radius: 8, offsetY: 3, elevation: 3 },
};
// iOS 27 glass recipe for floating controls over content — never inside opaque surfaces. Consumed via the RN 0.83 Fabric `boxShadow` style prop, split in two homes because Fabric paints inset shadows under children: `ring` (hairline + ambient lift) sits on the unclipped wrapper, `highlight` (inset top/bottom speculars) sits on an absolute overlay inside the clipped stack. Per theme because glass floats over unknown content.
export interface DesignBoxShadowGlass {
  ring: string;
  highlight: string;
}
export interface DesignBoxShadow {
  glass: Record<"light" | "dark", DesignBoxShadowGlass>;
  // Same glass, contained: an orb sitting INSIDE a list row has ~7pt of air above and below it, so the ambient lift's
  // 8/24 would spill onto the rows either side. Shorter throw, lighter wash — the ring is what says "glass" anyway.
  glassContained: Record<"light" | "dark", DesignBoxShadowGlass>;
  // Sheet card ring — iOS 27 kit values (hairline + deep ambient), heavier than the orb glass ring. The kit's 1.25px side speculars are deliberately omitted: sub-pixel ticks read as noise at card scale and the kit extracts no dark values for them.
  sheet: Record<"light" | "dark", string>;
  // SegmentedControl selected-pill lift (.q-seg-on) — CSS blur rendered verbatim by Fabric (legacy shadowRadius would halve it).
  control: string;
  // Excerpt spotlight edge light: the web BorderGlow's ladder, cut where the mask cuts. Its 50px tier blurred past
  // glowReach (26) and was rasterised only to be masked away; its inset half is invisible over a white paragraph.
  excerptRim: string;
  // Leading edge of the page that slides aside for the drawer. Barely there on purpose: enough to say the chat is ON
  // TOP of the page behind it, not enough to read as a drop shadow.
  pageEdge: Record<"light" | "dark", string>;
  composerCard: string; // the solid composer card's soft lift
  attachStrip: string; // the strip floating above the composer
  attachRemove: string; // the 28pt remove x on a photo or file
  actionSheet: string; // the two cards of an action sheet (Clear chats)
  fileTile: string; // the type tile inside a file row
  // Chats drawer: the open row's hairline lift, the row lifted by a long-press, and the tile of an empty or failed list
  // (also the Consent bear tile: both are the kit's q-tile).
  drawerRowOn: string;
  liftedRow: string;
  stateTile: string;
  profileAvatar: string; // the Settings profile avatar's soft lift
  liftedChip: string; // a size chip lifted by its long-press menu, under its separator ring
}
export const boxShadow: DesignBoxShadow = {
  glass: {
    // Rest-wash hairline is an opaque near-white per theme (iOS 27 kit §19) — a translucent white rim washed out over busy content.
    light: {
      ring: "0 0 0 0.5px #ebebeb, 0 8px 24px rgba(0,0,0,0.12)",
      highlight:
        "inset 0 1px 1px rgba(255,255,255,0.55), inset 0 -1px 1px rgba(255,255,255,0.2)",
    },
    dark: {
      // No hairline in Dark: the frames draw none, and a light rim reads as a bright outline on the black page.
      ring: "0 8px 24px rgba(0,0,0,0.4)",
      highlight:
        "inset 0 1px 1px rgba(255,255,255,0.18), inset 0 -1px 1px rgba(255,255,255,0.06)",
    },
  },
  pageEdge: {
    light: "-6px 0 18px rgba(0,0,0,0.06)",
    dark: "-6px 0 18px rgba(0,0,0,0.5)",
  },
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
  sheet: {
    light: "0 0 0 0.5px #dbdbdb, 0 8px 48px rgba(0,0,0,0.25)",
    dark: "0 0 0 0.5px rgba(255,255,255,0.15), 0 8px 48px rgba(0,0,0,0.5)",
  },
  control: "0 2px 6px rgba(0,0,0,0.08)",
  composerCard: "0 6px 24px rgba(0,0,0,0.08)",
  attachStrip: "0 8px 24px rgba(0,0,0,0.1)",
  attachRemove: "0 0 0 0.5px rgba(0,0,0,0.06), 0 1px 3px rgba(0,0,0,0.14)",
  actionSheet: "0 8px 32px rgba(0,0,0,0.18)",
  fileTile: "0 1px 2px rgba(0,0,0,0.06)",
  drawerRowOn: "0 1px 3px rgba(0,0,0,0.06)",
  liftedRow: "0 12px 32px rgba(0,0,0,0.18)",
  stateTile: "0 12px 30px rgba(0,0,0,0.1)",
  profileAvatar: "0 8px 24px rgba(0,0,0,0.07)",
  liftedChip: "0 10px 30px rgba(0,0,0,0.18)",
  excerptRim: [
    "0 0 0 1px rgba(245,218,163,1)",
    "0 0 1px rgba(245,218,163,0.6)",
    "0 0 3px rgba(245,218,163,0.5)",
    "0 0 6px rgba(245,218,163,0.4)",
    "0 0 15px rgba(245,218,163,0.3)",
    "0 0 24px 2px rgba(245,218,163,0.2)",
  ].join(", "),
};
// Per-component layout constants. Shape `{ component: { key: number } }` keeps the call sites unambiguous.
export interface DesignComponentLayout {
  toast: {
    insetX: number; // 16 — horizontal viewport inset (full-width capsule)
    minHeight: number; // 56 — capsule min height
    gap: number; // 12 — icon / text / action gap
    padLeft: number; // 16 — leading inset
    padRight: number; // 8 — trailing inset, so the action pill hugs the edge
    padRightBare: number; // 16 — trailing inset with no action
    padY: number; // 10 — vertical inset once a body line sits under the title (8 for a title alone)
    iconSize: number; // 20 — the tone glyph
    textGap: number; // 1 — between the title and its body
    stacked: { radius: number; padTop: number; padRight: number; padBottom: number; padLeft: number; gap: number; headGap: number; iconSize: number; iconTop: number; actionPadY: number }; // accessibility sizes: 30 / 18 16 16 18 / 14 / 12 / 26 / 4 / 12
    topOffset: number; // 8 — gap below the FloatingHeader orb row so the pill never touches the orbs
    slideDistance: number; // 12 — enter/exit slide distance (slide down from above for top-anchored toast)
    swipeDismissDistance: number; // 24 — upward drag that dismisses the capsule
  };
  composer: {
    inputFontSize: number; // 17 — iOS body (iMessage compose size)
    inputLineHeight: number; // 22 — iOS body leading (shared with maxLines calc)
    inputPaddingY: number; // 8  — symmetric vertical padding (shared with maxLines calc)
    minBottomPad: number; // 8  — used when the safe-area bottom is 0 (no notch); also when the keyboard is open
    chipScrollPadX: number; // 12 — attachment chip ScrollView horizontal padding
    chipScrollPadTop: number; // 10 — attachment chip ScrollView top padding
    chipScrollGap: number; // 8  — attachment chip ScrollView gap
    orbSize: number; // 38 — composer orb diameter (matches w-9.5/h-9.5 tailwind class)
    orbRowPaddingY: number; // 10 — vertical padding on the orb flex-row (applied numerically — py-2.5 renders 8.75 under the 14px rem)
  };
  modelPicker: {
    descriptionMaxLines: number; // 2 — Ollama-site mirror
    cardRadius: number; // 22 — grouped model cards
    rowPadX: number; // 14 — a model row's leading and trailing inset
    // A centred state (offline, could not load, no models, no matches): its tile, lines and buttons.
    state: { padX: number; gap: number; tileGap: number; icon: number; actionsTop: number; actionsGap: number };
    noMatches: { padTop: number; padBottom: number; buttonTop: number }; // 22 / 6 / 10
    notice: { gap: number; padX: number }; // 8 / 4 — a quiet line with its glyph
    // Loading: the label's air, the gap between a row's two bars, and each bar's height and corner.
    skeleton: {
      labelPadY: number;
      barGap: number;
      name: { height: number; radius: number };
      line: { height: number; radius: number };
      context: { height: number; radius: number };
    };
    libraryLink: Record<"sm" | "md", { minHeight: number; padY: number; glyph: number }>; // 52/8/17 · 60/12/19
    filterSummary: { gap: number; pullUp: number; pullDown: number }; // 4 / 4 / 2 — "7 of 24 models · Clear" tucked between the chips and the list
    headGap: number; // 2 — the sheet head to the Default Model line under it
    titleMaxScale: number; // 28 / 17 — the AX frame stops the sheet's title at 28pt
    defaultLinePull: number; // 4 — that line tucked up under the title
    edgeFade: { top: number; bottom: number }; // 24 / 56 — the list fading into the sheet under the controls and at its foot
    libraryGap: number; // 14 — the families, then How it works, in Get More Models
    libraryStatePadY: number; // 32 — around the library's spinner or its empty line
    howItWorks: { minHeight: number }; // 56 — a How it works row
    freeSpaceInset: number; // 6 — "41.2 GB free" off the trailing edge, beside the Fits chip
    contextMinWidth: number; // 26 — the context column, so the meters line up down the list
    filterCountOnOpacity: number; // 0.75 — a filter chip's count while it is on
    inUse: { logoGap: number; textGap: number; labelTracking: number; titleTracking: number; chipsTop: number }; // 14 / 2 / 0.3 / -0.4 / 2
    listPadBottom: number; // 40 — air under the list's last line, above the home indicator
    capabilityTracking: number; // -0.3 — the In use chips' label, so all its facts fit on one line
    hairlineBox: number; // 1 — the design lays each 0.5pt card border and row hairline out as a full point
    chipGap: number; // 6 — between the size chips of a family card (.q-chips)
    sizeChipGap: number; // 4 — inside a size chip, between its glyph, label and size
    stoppedNote: { gap: number; iconGap: number; iconTop: number }; // 10 / 6 / 1 — why a download stopped, its buttons under it
    familyCard: {
      padTop: number; // 12
      padX: number; // 14
      padBottom: number; // 14
      gap: number; // 10 — head, chips, status lines
      headGap: number; // 12 — logo to text
      lineGap: number; // 1 — title to the line under it
      titleGap: number; // 8 — the provider's name to its count
      chipIndent: number; // 48 — chips start under the title text: the 36pt logo plus 12
      statusIndent: number; // 50 — the line under the chips
    };
    liftedChip: { grow: number; padGrow: number }; // 4 / 2 — the chip lifted by its menu, a step taller and wider (28 → 32)
    chipProgressMargin: number; // 2 — the bar inside a downloading chip, off its label and percent
    linkGlyphGap: number; // 3 — "Turn On in Settings" to its arrow
    // A provider's tile (.q-logo): tile, corner and mark for sm 30, md 36, lg 48, xl 52; at accessibility text sizes each
    // steps up (a row's 30 tile to 46, a family's 36 to 48, the In use card's mark to 30).
    logo: Record<"sm" | "md" | "lg" | "xl", { tile: number; radius: number; mark: number }>;
    logoLarge: Record<"sm" | "md" | "lg" | "xl", { tile: number; radius: number; mark: number }>;
    spinnerGap: number; // 5 — a footnote spinner to its words ("Getting ready…")
    swipeAction: { width: number; gap: number; labelGap: number }; // 84 / 8 / 4 — a card's Remove behind its swipe
  };
  shimmerText: {
    bandWidth: number; // 0.3 — share of the label the highlight spans. Spread wider it stops being a band and becomes
    // a wash that nobody notices crossing.
  };
  // iOS 27 Scroll Edge Effect. One intensity for every edge that uses it: header, composer, drawer panel.
  scrollEdgeBlur: {
    intensity: number; // 60 — peak blur where content meets the edge
    bottomFade: number; // 150 — the page-colour wash under the composer, from the screen's bottom edge
  };
  // Side drawer: the chats panel slides over the page. Gesture thresholds live here too, since the pull has to lose to
  // a vertical scroll and to a row's own swipe.
  drawer: {
    profileGap: number; // 12
    profileTextGap: number; // 1 — between the name and the plan line
    listBottomPad: number; // 16 — air under the last chat row
    titleGap: number; // 10 — between the Chats title and its New chat orb
    rowInset: number; // 8 — chat row inset from the drawer edge
    rowRadius: number; // 14
    rowMinHeight: number; // 44
    rowPadX: number; // 14
    rowGap: number; // 10 — between a row's title and its trailing mark (dots, unread dot, date)
    panelRadius: number; // 34 — the panel's trailing corners
    widthRatio: number; // 0.75 — three quarters of the screen, the page stays visible beside it
    edgeWidth: number; // 28 — how far in from the screen edge a pull is accepted: left to open, right to close
    activateX: number; // 12 — horizontal travel before the pan claims the gesture
    failY: number; // 12 — vertical travel that hands it back to the list
    openThreshold: number; // 0.5 — released past halfway, it opens
    flingVelocity: number; // 600 — px/s that decides direction regardless of position
    sectionInsetX: number; // 22 — section labels sit inside the rows' own text inset
    sectionTopFirst: number; // 6 — air above the first section label
    sectionTop: number; // 18 — air above every later one
    sectionBottom: number; // 6
    titleTracking: number; // -0.4 — the Chats title
    headerGap: number; // 12 — between the title row and the search field
    headerPadBottom: number; // 8
    unreadDot: number; // 9 — the accent dot on a finished reply not seen yet
    answeringDot: number; // 6 — each of the three dots on a chat still answering
    answeringGap: number; // 3
    answeringDim: number; // 0.3 — the faintest a dot gets as the ripple passes, and the last dot at rest
    searchRowPadY: number; // 9 — air above and below a two-line message hit, so it keeps the list's 44pt rhythm
    searchLineGap: number; // 2 — between a message hit's title line and its matching line
    searchDateGap: number; // 8 — title to date on a message hit (a title hit keeps rowGap)
    profileRowHeight: number; // 56
    profileRadius: number; // 16
    profileInset: number; // 8 — the profile row's inset from the drawer edge
    profilePadLeft: number; // 8
    profilePadRight: number; // 12
    previewMinHeight: number; // 48 — the row lifted by a long-press
    fullSwipeRatio: number; // 0.6 — drag past this share of the row width and Delete takes effect at once
  };
  // Cross-fade between two icons in one box (menu ↔ close). The fades are OFFSET, not mirrored: a shrinking glyph
  // collapses onto the centre where the arriving one already has strokes, and two lines in one pixel read as doubled.
  iconSwap: {
    startScale: number; // 0.6 — the incoming glyph is already legible when it appears, not a dot growing at the centre
    exitScale: number; // 1.2 — the outgoing one leaves OUTWARD. Shrinking would collapse it onto the very point the
    // arriving glyph occupies, and two stroke sets in the same pixels read as one doubled line.
    fadeOutBy: number; // 0.45 — fully gone by here
    fadeInFrom: number; // 0.35 — starts here, overlapping just enough to read as a cross-fade
  };
  // UISwitch geometry — 51×31 track, round white knob (the frames' Memory switch).
  toggleSwitch: {
    trackWidth: number; // 51
    trackHeight: number; // 31
    knobWidth: number; // 27
    knobHeight: number; // 27
    inset: number; // 2 — knob padding inside the track
    knobStretch: number; // 6 — press-state width growth, anchored to the active edge (kit Pressed variants)
  };
  // The design's .q-seg: a 36pt pill track, the selected option inset 3, a count beside its label. AX: 52 / 4.
  segmentedControl: {
    height: number; // 36
    inset: number; // 3 — pad between the track edge and the selected option
    countGap: number; // 6 — between a label and its count
    optionPaddingX: number; // 6 — so a long label never touches the pill's edge
    ax: { height: number; inset: number; maxTextScale: number }; // 52 / 4 at accessibility sizes, labels capped at AX3's 24pt (1.6)
  };
  // iOS 27 inset-grouped list geometry (§15).
  listSection: {
    cardRadius: number; // 22 — the design's .q-card
    stroke: number; // 1 — card outlines and row separators, inside the row pitch, as the frames draw them
    insetX: number; // 16 — horizontal inset of the card from the screen edge
    rowHeightRegular: number; // 52 — regular (single-line) row height inside the card
    iconTile: number; // 30 — the soft square behind a row's icon
    iconTileRadius: number; // 9
    iconTileLarge: number; // 40 — the tile at accessibility text sizes
    iconTileLargeRadius: number; // 11
    rowPadY: number; // 8
    rowPadRight: number; // 14 — leaves the chevron optically inside the card edge
    rowGap: number; // 12 — between the tile, the body, the value and the chevron
    rowGapLarge: number; // 14 — the same gap at accessibility sizes, where rows also pad 14 top and bottom
    bodyGapLarge: number; // 2 — between a row's title and the line under it at accessibility sizes
    labelGap: number; // 7 — section label, card and footnote
    labelGapLarge: number; // 8
    labelTracking: number; // 0.2 — letter spacing of the uppercase section labels
    pageGap: number; // 22 — between the sections of a pushed page
    pageGapLarge: number; // 26
    pageBottomPad: number; // 40 — air under the last section, beyond the safe area
    navGap: number; // 10 — between the nav row and the first section
    bottomEdge: number; // 150 — the page colour washes over content scrolling off the bottom, across this height
    hardEdgeOverhang: number; // 6 — the hard scroll edge ends this far under the nav row
    edgeShowDistance: number; // 12 — scroll travel over which an edge fades in once content moves under it
    noticeGlyph: number; // 19 — the bare info glyph of a notice row (.q-notice), set 1pt down to sit on the first line
    noticeGlyphTop: number; // 1
    badgeHeight: number; // 24 — a value drawn as a capsule badge (Plan), a floor that grows with the text
    badgePadX: number; // 10
  };
  // Attachment chip image thumbnail (60-pt square).
  attachmentChipThumb: number; // 60
  attachmentChipMaxWidth: number; // 200 — text doc chip max-width
  attachmentChipIconWrap: number; // 22 — small inner doc-icon halo
  attachmentChipRemoveBadge: number; // 20 — remove-X badge diameter; mirrors the w-5.25 Tailwind tier
  attachmentChipRemoveBadgeHitSlop: number; // 10 — touch-target padding around the remove-X badge
  // Three floating orbs at the top of the chat screen (FloatingHeader).
  floatingHeader: {
    topGap: number; // 0  — the orb row sits right on the safe-area top (y 62 on a 402×874 iPhone)
    sidePad: number; // 16 — horizontal padding of the orb row
    height: number; // 56 — topGap + orb height + breathing gap: the thread starts here below the safe area (MessageList topInset)
    actionsWidth: number; // 88 — the More | New chat capsule, and the leading slot that keeps the model pill centred
    pillMaxWidth: number; // 190 — the model pill truncates past this
    pulseInset: number; // 5 — how far the Select model ring sits outside the pill
    pulseWidth: number; // 2 — its stroke
    pulseRest: number; // 0.28 — its opacity at rest (and with Reduce Motion)
    dividerHeight: number; // 20 — hairline between More and New chat
    orbHeight: number; // 44 — header orb diameter (HIG tap-target minimum; applied numerically — w-11/h-11 render 38.5 under the 14px rem)
  };
  emptyState: {
    auraSize: number; // 360 — the Aqua glow behind the bear, light to its edge as the kit's rings and their 40pt glow reach
    // The glow's falloff from the centre (offset 0) to its edge (1), measured off the Welcome and Home frames.
    auraStops: readonly { offset: number; opacity: number }[];
    auraStrength: { light: number; dark: number }; // 1 / 0.8 — the same light reads stronger on black, so Dark draws less
    gap: number; // 20 — between the tile and the greeting
    greetingStyle: { fontSize: number; lineHeight: number; letterSpacing: number };
    maxTopGap: number; // 194 — the hero centres between the header and the composer stack, but never sits lower than this below the header
    fadeGap: number; // 12 — the air it keeps above a growing composer before it fades out
    crowdedTopShare: number; // 0.25 — with the attach panel over a strip, the hero takes a quarter of the free room above it
    compact: { gap: number; textGap: number; maxTopGap: number };
  };
  // The design's tile (.q-tile): the bear's square, and a state's icon square. lg 84/26 with the 48pt bear, sm 60/19 with 34.
  tile: { lg: { size: number; radius: number; bear: number }; sm: { size: number; radius: number; bear: number } };
  // Chats drawer states (empty, couldn't load, no results) and its swipe actions.
  drawerState: {
    iconSize: number; // 26
    gap: number; // 14 — between the tile, the text and the button
    padX: number; // 28
    actionWidth: number; // 74 — Pin / Delete swipe action
    actionGap: number; // 6 — between the action and the sliding row
    skeletonRowHeight: number; // 14
    skeletonSectionHeight: number; // 18 — the placeholder for a section label
    skeletonLabelHeight: number; // 10 — the bar inside that placeholder
    textGap: number; // 4 — between a state's title and its line
    emptyGap: number; // 16 — the lone-line empty list spaces its tile, line and button wider
    actionTop: number; // 4 — extra air above Try Again on the couldn't-load state
    bottomPad: number; // 24 — keeps a state's group a little above the drawer's centre
  };
  // The wash behind a message a search hit opened.
  // insetX 6 — the wash's inset from the screen edge: the 16pt reading margin less its 10pt bleed (bleedX) past the text.
  // contextAbove 142 — the hit opens this far under the header, the question that led to it in view above.
  searchHit: { insetX: number; padY: number; radius: number; bleedX: number; contextAbove: number };
  // The pill search field (.q-search), shared by the chats drawer and the model picker.
  searchField: {
    height: number; // 40
    padLeft: number; // 14
    padRight: number; // 6 — the clear button sits close to the edge
    padRightClear: number; // 10 — with the clear button showing
    gap: number; // 8
    icon: number; // 18 — magnifier and clear glyph
    disabledOpacity: number; // 0.55 — nothing to search yet (the model sheet frames; the drawer's 0.45 is the minority)
    ax: { height: number; padX: number; gap: number; icon: number; maxTextScale: number }; // 56 / 16 / 10 / 26 at accessibility sizes, text capped at AX3's 31pt
  };
  // Shared notice for a chat that cannot open (loading failed, unavailable, a new chat that failed): tile, title, line, actions.
  chatNotice: {
    insetX: number; // 16 — outer inset from the screen edge
    padX: number; // 24 — inner padding
    gap: number; // 16 — between the tile, the text and the actions
    tileSize: number; // 64
    tileRadius: number; // 20
    iconSize: number; // 28
    textGap: number; // 6
    actionsGap: number; // 2
    actionsTop: number; // 4
    actionPadX: number; // 28 — the primary button's side padding
    composerRoom: number; // 140 — kept clear at the bottom when the composer stays on screen
  };
  // The design's .q-tag: 20 tall, 6 sides, 6 corners; 34 / 9 / 9 at accessibility sizes (the model sheet's AX frames).
  tag: { regular: { height: number; padX: number; radius: number }; large: { height: number; padX: number; radius: number } };
  pillToggle: {
    height: number; // 32
    padLeftOn: number; // 7 — the glyph disc sits close to the edge
    padLeftOff: number; // 9
    padRight: number; // 12
    gap: number; // 6
    glyphDisc: number; // 20 — accent disc behind the glyph while on
    // Accessibility sizes (frame 054): 44pt tall, disc 28 with a 19 glyph, label capped at 24pt (1.6× subhead).
    large: { height: number; padLeftOn: number; padLeftOff: number; padRight: number; gap: number; glyphDisc: number; glyph: number; maxTextScale: number };
  };
  composerCard: {
    radius: number; // 28
    // The frames' 100pt card (CSS 14 / 12 / 10 around a 22pt line and a 40pt bar, plus their 1pt borders); iOS sets a
    // line's extra leading above the text, so the field's glyphs need 1pt less on top to land where the frames put them.
    padTop: number; // 13
    padRight: number; // 10
    padBottom: number; // 11.5
    padLeft: number; // 18
    gap: number; // 13 — between the text and the button bar
    sidePad: number; // 12 — card inset from the screen edges
    buttonSize: number; // 40 — plus and send
    barGap: number; // 8
    jumpGap: number; // 10 — air between the card and the scroll-to-latest orb
    floatGap: number; // 9 — air between the card and the strip or panel floating over it
    hintGap: number; // 12 — and the no-model hint
    // The no-model hint: a 34pt glass capsule (it grows with the text), circle-dashed glyph 15.
    hint: { height: number; padY: number; padLeft: number; padRight: number; gap: number; glyph: number };
    sendStroke: number; // 2.4 — the send arrow
    stopGlyph: number; // 14 — the stop square while a reply runs
    stopGlyphRadius: number; // 4
    dropRing: number; // 4 — the accent halo around the card while an image is dragged over it
    dropBorder: number; // 2 — the accent outline of the drop target
    frameBorder: number; // 1 — the frames' resting border, already inside the paddings above
    disclaimerGapTop: number; // 6 — below the card
    disclaimerGapBottom: number; // 4
    maxWidth: number; // 672 — the reading column: the card, its strip and the panel stop growing here on wide screens
    // "Editing message" strip over the field: 6 gap, pulled 6 up and 4 right so the × sits in the card's corner.
    editStrip: { gap: number; pullTop: number; pullRight: number };
    // Accessibility sizes (frame 054, AX3): 52pt + and send with 28 / 26 glyphs, 2pt more on top, 1pt more between rows.
    ax: { buttonSize: number; plusGlyph: number; sendGlyph: number; padTopGrow: number; gapGrow: number };
  };
  attachStrip: {
    radius: number; // 24 — the floating card above the composer
    pad: number; // 8
    gap: number; // 8
    tile: number; // 72 — photo tile, and the height of a file row
    tileRadius: number; // 16
    removeSize: number; // 28 — remove x
    removeInset: number; // 4
    badge: number; // 20 — red alert badge on a bad tile
    sentTile: number; // 64 — photo tile in a sent message
    sentRadius: number; // 14
    ringSize: number; // 40 — the preparing ring on a photo
    ringStroke: number; // 3
    fileRowWidth: number; // 200 — a file row in the strip
    fileIconBox: number; // 40 — the type tile inside a file row
    removeHit: number; // 44 — hit area of the 28pt remove x
    invalidPhotoWidth: number; // 84 — a bad photo's column, wide enough for its two-line reason
    invalidBorder: number; // 2 — the red border of a bad item
    badgeInset: number; // 5 — the alert badge from the tile's corner (outside the file glyph's box)
    reasonGap: number; // 5 — item to its reason line
    metaGap: number; // 6 — size and tag on a file row
    // The strip's one line for the whole pile: 10 under it, 6 gap, 4 in, a 15pt glyph at 2.2.
    reason: { padBottom: number; gap: number; padLeft: number; glyph: number; stroke: number };
    // A file row: 12 / 8 sides in the strip, 10 / 14 sent, 10 gap, a 40pt type tile with 10 corners and a 19pt glyph.
    fileRow: {
      padLeft: number;
      padRight: number;
      sentPadLeft: number;
      sentPadRight: number;
      padY: number;
      gap: number;
      iconRadius: number;
      glyph: number;
      glyphStroke: number;
      textGap: number;
      sentTextGap: number;
    };
  };
  attachPanel: {
    radius: number; // 30
    pad: number; // 10
    gap: number; // 8
    tileHeight: number; // 88 — Camera / Photos / Files
    tileRadius: number; // 22
    cardRadius: number; // 22 — the Thinking card
    tilePadY: number; // 10 — a source tile grows past 88 with the text
    tilePadX: number; // 6
    tileGap: number; // 8 — glyph to word
    labelMinScale: number; // 0.6 — how far a tile's word shrinks before it would be cut
    rowBodyGap: number; // 1 — Thinking to its line
    rowGlyph: number; // 17 — the brain in the Thinking row's box
    maxHeightRatioLarge: number; // 0.32 — at accessibility sizes the panel scrolls past this share of the screen
    // The full-panel line ("A message carries up to 8 attachments."): 6 gap, 8 sides, 4 on top, 15 glyph.
    notice: { gap: number; padX: number; padTop: number; glyph: number };
  };
  // The full-screen view of a sent photo.
  photoViewer: {
    buttonSize: number; // 44 — close and share
    maxZoom: number; // 5 — pinch ceiling
    doubleTapZoom: number; // 2.5 — where a double tap lands
    dismissDistance: number; // 120 — drag down past this and the viewer closes
    dismissVelocity: number; // 900 — or flick down faster than this
    sideInset: number; // 16
  };
  consent: {
    sidePad: number; // 16
    heroTopGap: number; // 6 — under the status bar, to the bear tile
    heroToCards: number; // 18 — headline to the first promise
    heroGap: number; // 12 — the bear tile to the headline
    headlineGap: number; // 6 — the headline to its subtitle
    promiseGap: number; // 10 — between the promise cards
    cardRadius: number; // 22
    cardPadY: number; // 16
    cardPadLeft: number; // 14
    cardPadRight: number; // 16
    cardPadBottom: number; // 14
    cardGap: number; // 14
    iconBox: number; // 48
    iconRadius: number; // 15
    panelMargin: number; // 14 — the open Details panel inside its card
    panelRadius: number; // 16
    panelPad: number; // 14
    panelGap: number; // 12 — the sentence to its link
    linkGap: number; // 4 — the link's label to its arrow
    linkIcon: number; // 15 — the arrow after the link
    textGap: number; // 2 — title, sentence and Details
    titleGap: number; // 10 — the title to Memory's switch
    titleSwitchPad: number; // 4 — drops the title to the switch's centre line
    detailsGap: number; // 1 — Details to its chevron
    detailsTop: number; // 6 — above the Details row
    footerTopPad: number; // 20 — above the first button
    footerGap: number; // 6
    edgeHeight: number; // 40 — the fade above the pinned foot
    topEdgeExtra: number; // 56 — the top edge reaches this far under the status bar once the page scrolls
    errorGap: number; // 8 — the error's icon to its line
    errorPadX: number; // 6
    errorPadBottom: number; // 6 — above the button
    errorIconTop: number; // 1 — centres the icon on the first line
    linksGap: number; // 10 — between Privacy Policy, the dot and Terms of Service
    linksRowGap: number; // 2 — when the links wrap
    linksPadTop: number; // 4
    // The links' touch area, grown to 44pt without reaching into the button above.
    linkHitSlop: { top: number; bottom: number; left: number; right: number };
    // At AX3 (body 31pt) everything stacks; these are the frame's values at that size and scale with it beyond.
    ax: {
      referenceScale: number; // 1.8235 — AX3 body 31 / 17
      contentGap: number; // 22
      topGap: number; // 10 — under the status bar, to the bear tile
      headlineGap: number; // 10 — the headline to its subtitle
      headlineTracking: number; // 0.2
      cardPad: number; // 18
      cardGap: number; // 12
      iconBox: number; // 56
      iconRadius: number; // 17
      iconGlyph: number; // 28
      detailsGap: number; // 2
      chevron: number; // 24 — the Details chevron and the link's arrow
      errorIcon: number; // 32 — the sign-in error's icon, grown with its line
      headline: { fontSize: number; lineHeight: number };
      subtitle: { fontSize: number; lineHeight: number };
      title: { fontSize: number; lineHeight: number };
      summary: { fontSize: number; lineHeight: number };
      details: { fontSize: number; lineHeight: number };
      footerGap: number; // 4
    };
  };
  // The launch outline (Onboarding · launch): Home's header and composer as bare shapes, measured off the frame.
  launchOutline: {
    pillWidth: number; // 124 — the model pill at rest
    cardHeight: number; // 99 — the composer card with an empty field
    cardBottomGap: number; // 28 — the card above the safe area
  };
  welcome: {
    sidePad: number; // 16
    heroLift: number; // 104 — bottom padding that lifts the hero above the screen's centre
    heroGap: number; // 28 — between the tile and the headline
    buttonLift: number; // 16 — above the safe area
    headline: { fontSize: number; lineHeight: number; letterSpacing: number };
    headlineMaxScale: number; // 1.76 — the headline stops at 60pt, as iOS's Large Title does at AX5
  };
  // Fenced code in a reply: 18 corners, a 40pt head (lang + Copy), Menlo 13 on 19 in a 12/14 body under a 64pt fade.
  codeBlock: {
    radius: number;
    headPadLeft: number;
    headPadRight: number;
    headPadY: number;
    copyHeight: number;
    copyGap: number;
    copyIcon: number;
    copyStroke: number;
    bodyPadX: number;
    bodyPadY: number;
    lineHeight: number;
    fadeWidth: number;
    // At accessibility sizes the code stops at 22 on 32 (AX3), padded 16 a side, the head 10 / 14 / 10 / 16.
    ax: { fontSize: number; lineHeight: number; bodyPadX: number; headPadLeft: number; headPadRight: number; headPadY: number };
  };
  thinkingPill: { height: number; padLeft: number; padRight: number }; // 30 — the collapsed reasoning chip
  replyNotice: { radius: number; iconCircle: number; actionInset: number }; // 18 / 32 / 42 — failure card (.q-notice): corner, glyph disc, actions aligned under the text
  // The failure card's insides: padded 12 (14 leading), message and actions 12 apart, disc 10 before the text, which
  // starts 6 down to centre its first line on the disc, title and detail 2 apart, buttons 8 apart.
  replyNoticeBody: { padY: number; padLeft: number; padRight: number; gap: number; glyphGap: number; textTop: number; textGap: number; actionGap: number; glyph: number };
  reasoningRule: { marginLeft: number; paddingLeft: number }; // 17 / 13 — plain reasoning under a hairline that starts below the brain
  sourceChip: { height: number; padLeft: number; padRight: number; moreInset: number; gap: number }; // 30 / 8 / 10 / 9 / 4 — a site in the Sources row; the "+N" chip pads 9 each side
  thinkingSteps: {
    indent: number; // 8 — the timeline sits this far in from the reply edge
    mark: number; // 20 — the check disc and the live ring
    markGap: number; // 12 — between the mark and the step text
    rail: number; // 1.5 — the line joining a step to the next
    railTop: number; // 4 — air between a mark and the rail under it
    titleHeight: number; // 20
    stepGap: number; // 14 — under a step that has a successor
    bodyTop: number; // 4
    bodyGap: number; // 6
    bodyLineHeight: number; // 19
    rise: number; // 8 — a step arrives rising this far
    stagger: number; // 40 — ms between steps arriving
  };
  replyAx: { actionBoxWidth: number; actionBoxHeight: number; actionIcon: number; actionGap: number; replyGap: number }; // AX3 sizes: icons 26 in 52x48 boxes, 10 apart, a reply's parts 18 apart
  // The icon row under a message (.q-icon-actions): boxes 2 apart, pulled 9 out so the glyph meets the text edge, and
  // the "Web search · Thinking" label 8 before the first box.
  messageActions: { gap: number; pull: number; stroke: number; labelGap: number };
  // A user bubble (.q-bubble): 300 wide at most on iPhone (every frame draws 300), 22 corners, padded 11/16; the edit
  // ring takes 2 of that padding so the bubble does not grow.
  userBubble: { maxWidth: number; radius: number; padX: number; padY: number; editRing: number };
  // The conversation column (design .q-thread): first turn 12 under the header orbs, turns 18 apart, a user bubble's
  // icons 4 under it, a reply's parts 12 apart, sent attachments 10 above their bubble.
  thread: { topGap: number; turnGap: number; userActionsGap: number; partGap: number; attachmentsGap: number; showMoreGap: number };
  // A reply's table: 14 corners, cells padded 8/12, a 44pt fade into the page where its rows run on sideways.
  // rule 0.5 — the column and row rules at the frame's 0.5pt: the 1px hairline read lighter than the table frame draws.
  markdownTable: { radius: number; padX: number; padY: number; fadeWidth: number; rule: number };
  // A reply's quote: a 3pt bar in fill-secondary, its text 12pt after it in label-secondary.
  markdownQuote: { barWidth: number; gap: number };
  // The design's .q-menu: every context and pull-down menu (Menu in components/ui), and the long-press layer under it.
  menu: {
    width: number; // 250
    itemHeight: number; // 44
    itemPadX: number; // 16
    itemPadY: number; // 11 — keeps the 44pt row at one line of body text, and air around it as the text grows
    iconSize: number; // 19 — the trailing glyph of a row
    iconStroke: number; // 1.9 — its stroke
    radius: number; // 22 — the glass panel's corner
    groupGap: number; // 8 — the fill band that sets the destructive group apart
    titleMinHeight: number; // 34 — the footnote line that names what the menu acts on
    titlePadY: number; // 6
    checkWidth: number; // 18 — the leading column of a picker's check
    checkGap: number; // 10 — between that column and the label
    previewGap: number; // 10 — between a lifted preview and its menu
    nearGap: number; // 8 — between the header capsule, or a sent bubble, and its menu
    scaleFrom: number; // 0.9 — a menu opens out of its source from this scale
    backdropBlur: number; // 24 — blur of the page behind a long-press preview
    maxTextScale: number; // 2 — labels stop growing here; past it the menu widens instead, toward the display
    sideInset: number; // 8 — the nearest a menu comes to the display's sides
  };
  // The iOS action sheet of Clear chats: a floating card of choices and a Cancel card apart, no grabber.
  actionSheet: { rowHeight: number; sideInset: number; bottomInset: number; gap: number; radius: number };
  // The action sheet's title and message block: 14 above, 12 below, 20 at the sides, the two lines 2 apart.
  actionSheetMessage: { padTop: number; padBottom: number; padX: number; gap: number };
  // Edit Fact's floating card: 14 around the head and field, 16 under the field; the field 52 tall, 16 corners,
  // text 16 in from the leading edge, the clear glyph 12 from the trailing one and 8 after the text.
  factSheet: { padX: number; padBottom: number; gap: number; fieldMinHeight: number; fieldRadius: number; fieldPadLeft: number; fieldPadRight: number; fieldGap: number; clearHitSlop: number };
  themeMenu: { width: number; edgeInset: number; dropOffset: number }; // 220 — Settings theme menu; edgeInset 12 pulls it inside the row's trailing edge, dropOffset 12 grows it from the value
  iconButton: {
    defaultIconSize: number; // 22 — between iconSize.xl (20) and 2xl (24); tuned for 44pt tap targets
    // The round solid-fill variant (design .q-circle): close and back inside sheets and pages. At accessibility text
    // sizes the circle grows to `sizeLarge` and its glyph by `glyphGrowLarge` (Model · cloud · AX3).
    circle: {
      size: number;
      sizeLarge: number;
      glyph: number;
      glyphGrowLarge: number;
      stroke: number;
    };
  };
  // iOS 27 alert geometry — capsule-continuous 34pt card with full-width stacked buttons.
  alertDialog: {
    widthRatio: number; // 0.70 — share of the display width, clamped by the two below.
    widthMin: number; // 290 — the design's .q-dialog width, which 70% of an iPhone falls short of; narrower displays shrink it to fit.
    widthMax: number; // 420 — on a tablet 70% would stretch the card past a comfortable reading measure. The kit fixes its alert at 300pt, but ours also hosts an editable prompt, and 300 reads cramped for text you have to read and rewrite.
    cornerRadius: number; // 34
    padding: number; // 16 — .q-dialog's side and bottom padding
    blockPaddingTop: number; // 6  — tops the 16pt padding up to the card's 22pt
    blockPaddingX: number; // 4  — the message's own side inset
    blockPaddingBottom: number; // 18 — the message's 12pt foot plus the card's 6pt gap before the actions
    blockGap: number; // 6 — title→message gap; stock mt-* tiers miss it at the 14px rem
    buttonHeight: number; // 48
    buttonGap: number; // 8 — gap between the action pills (gap-2 renders 7px at the 14px rem, so exact pt lives here)
    // The one-line field of a prompt alert (Rename Chat): 44 tall, radius 14, 14 / 10 side insets, 16 below the title, 22 above the actions.
    field: { height: number; radius: number; padLeft: number; padRight: number; gap: number; gapAbove: number; gapBelow: number };
  };
  // iOS 27 button control heights — consumed as numeric style values (Tailwind h-* tiers stay rem-derived).
  // The design's .q-btn: 50 tall padded 20, .q-btn-sm 34 padded 14, the nav row's Save 44 padded 18; a leading glyph 6
  // before the label (18 large, 15 small). At accessibility sizes the pill grows from 56 with 12 above and below the label.
  button: {
    heightLarge: number; // 50
    heightNav: number; // 44
    heightMedium: number; // 34
    largePaddingX: number; // 20
    navPaddingX: number; // 18
    mediumPaddingX: number; // 14
    gap: number; // 6
    iconLarge: number; // 18
    iconMedium: number; // 15
    spinnerLarge: number; // 20 — the spinner beside a loading label (Onboarding · signing in)
    ax: { minHeight: number; padY: number; wrapRadius: number }; // 56 / 12 / 28: a label that wraps keeps this corner, not a pill
  };
  // AttachSheet round tile (Apple share-sheet style: circular orb + label below).
  attachTile: {
    orbDiameter: number; // 64 — round orb size (icon + tappable area)
  };
  // Excerpt menu: the dim spares the pressed block, so it is painted as a spread shadow around a rounded hole.
  excerptMenu: {
    spotlightRadius: number; // 14 — rounded cutout, a touch looser than the unit's own corner so it reads as a halo
    spotlightPadding: number; // 2  — breathing room between the text and the dim
    dimBlurIntensity: number; // 2 — the faintest blur that still registers; above this the surround reads as frosted
    glowReach: number; // 26 — how far the edge light spreads past the cutout (the original's glowRadius, scaled to a 14pt corner)
    rimWidth: number; // 1.5 — width of the mesh-gradient ring
    coneFadeStop: number; // 0.52 — where the half-plane mask fades out, i.e. how much of the rim carries colour
  };
  // Floating action bar shaped like the iOS text-selection menu: one capsule, actions inline, hairline between them.
  glassToolbar: {
    radius: number; // 999 — pill, the corner every other floating control already uses
    height: number; // 46 — the edit menu bar in the Overlays frames
    padX: number; // 4  — inset so a pressed action's chip never touches the rim
    padY: number; // 1  — same, vertically; actions are 44 tall (the HIG tap target)
    actionPadX: number; // 12 — breathing room around an inline label
    actionRadius: number; // 999 — a pressed action reads as a pill chip inside the bar
    dividerInsetY: number; // 12 — hairline stops short of the rim, the way iOS insets its menu separators
    anchorGap: number; // 8  — gap between the bar and the content it points at (not a kit value; iOS leaves the source visible)
    pageWidth: number; // 38 — the ‹ › box that turns the edit menu's page
    pageIcon: number; // 17 — its chevron
    // Kit fills the menu at 0.70 where the orb sits at 0.90, so the backdrop reads through; same bases as glassOrb.
    tint: Record<"light" | "dark", string>;
  };
  // GlassOrb tint + blur recipes per variant — component-specific, not semantic surfaces.
  glassOrb: {
    tint: Record<
      "light" | "dark",
      Record<"clear" | "regular" | "thick", string>
    >;
    blurIntensity: Record<"clear" | "regular" | "thick", number>;
  };
  // Spinner rotation cadence ≈ iOS UIActivityIndicator at ~1.2 rps → 833ms (in timingsNamed).
}
export const componentLayout: DesignComponentLayout = {
  toast: {
    insetX: 16,
    minHeight: 56,
    gap: 12,
    padLeft: 16,
    padRight: 8,
    padRightBare: 16,
    padY: 10,
    iconSize: 20,
    textGap: 1,
    stacked: { radius: 30, padTop: 18, padRight: 16, padBottom: 16, padLeft: 18, gap: 14, headGap: 12, iconSize: 26, iconTop: 4, actionPadY: 12 },
    topOffset: 8,
    slideDistance: 12,
    swipeDismissDistance: 24,
  },
  composer: {
    inputFontSize: 17,
    inputLineHeight: 22,
    inputPaddingY: 8,
    minBottomPad: 8,
    chipScrollPadX: 12,
    chipScrollPadTop: 10,
    chipScrollGap: 8,
    orbSize: 38,
    orbRowPaddingY: 10,
  },
  modelPicker: {
    descriptionMaxLines: 2,
    cardRadius: 22,
    rowPadX: 14,
    state: { padX: 20, gap: 6, tileGap: 10, icon: 26, actionsTop: 18, actionsGap: 10 },
    noMatches: { padTop: 22, padBottom: 6, buttonTop: 10 },
    notice: { gap: 8, padX: 4 },
    skeleton: {
      labelPadY: 2,
      barGap: 7,
      name: { height: 12, radius: 6 },
      line: { height: 9, radius: 5 },
      context: { height: 10, radius: 5 },
    },
    libraryLink: { sm: { minHeight: 52, padY: 8, glyph: 17 }, md: { minHeight: 60, padY: 12, glyph: 19 } },
    filterSummary: { gap: 4, pullUp: 4, pullDown: 2 },
    headGap: 2,
    titleMaxScale: 28 / 17,
    defaultLinePull: 4,
    edgeFade: { top: 24, bottom: 56 },
    libraryGap: 14,
    libraryStatePadY: 32,
    howItWorks: { minHeight: 56 },
    freeSpaceInset: 6,
    contextMinWidth: 26,
    filterCountOnOpacity: 0.75,
    inUse: { logoGap: 14, textGap: 2, labelTracking: 0.3, titleTracking: -0.4, chipsTop: 2 },
    listPadBottom: 40,
    capabilityTracking: -0.3,
    hairlineBox: 1,
    chipGap: 6,
    sizeChipGap: 4,
    stoppedNote: { gap: 10, iconGap: 6, iconTop: 1 },
    familyCard: { padTop: 12, padX: 14, padBottom: 14, gap: 10, headGap: 12, lineGap: 1, titleGap: 8, chipIndent: 48, statusIndent: 50 },
    liftedChip: { grow: 4, padGrow: 2 },
    chipProgressMargin: 2,
    linkGlyphGap: 3,
    logo: {
      sm: { tile: 30, radius: 9, mark: 18 },
      md: { tile: 36, radius: 11, mark: 20 },
      lg: { tile: 48, radius: 14, mark: 26 },
      xl: { tile: 52, radius: 15, mark: 28 },
    },
    logoLarge: {
      sm: { tile: 46, radius: 13, mark: 28 },
      md: { tile: 48, radius: 14, mark: 26 },
      lg: { tile: 48, radius: 14, mark: 26 },
      xl: { tile: 52, radius: 15, mark: 30 },
    },
    spinnerGap: 5,
    swipeAction: { width: 84, gap: 8, labelGap: 4 },
  },
  shimmerText: { bandWidth: 0.3 },
  scrollEdgeBlur: { intensity: 60, bottomFade: 150 },
  drawer: {
    profileGap: 12,
    profileTextGap: 1,
    listBottomPad: 16,
    titleGap: 10,
    rowInset: 8,
    rowRadius: 14,
    rowMinHeight: 44,
    rowPadX: 14,
    rowGap: 10,
    widthRatio: 0.75,
    panelRadius: 34,
    edgeWidth: 28,
    activateX: 12,
    failY: 12,
    openThreshold: 0.5,
    flingVelocity: 600,
    sectionInsetX: 22,
    sectionTopFirst: 6,
    sectionTop: 18,
    sectionBottom: 6,
    titleTracking: -0.4,
    headerGap: 12,
    headerPadBottom: 8,
    unreadDot: 9,
    answeringDot: 6,
    answeringGap: 3,
    answeringDim: 0.3,
    searchRowPadY: 9,
    searchLineGap: 2,
    searchDateGap: 8,
    profileRowHeight: 56,
    profileRadius: 16,
    profileInset: 8,
    profilePadLeft: 8,
    profilePadRight: 12,
    previewMinHeight: 48,
    fullSwipeRatio: 0.6,
  },
  iconSwap: {
    startScale: 0.6,
    exitScale: 1.2,
    fadeOutBy: 0.45,
    fadeInFrom: 0.35,
  },
  toggleSwitch: {
    trackWidth: 51,
    trackHeight: 31,
    knobWidth: 27,
    knobHeight: 27,
    inset: 2,
    knobStretch: 6,
  },
  segmentedControl: { height: 36, inset: 3, countGap: 6, optionPaddingX: 6, ax: { height: 52, inset: 4, maxTextScale: 1.6 } },
  listSection: {
    cardRadius: 22,
    stroke: 1,
    insetX: 16,
    rowHeightRegular: 52,
    iconTile: 30,
    iconTileRadius: 9,
    iconTileLarge: 40,
    iconTileLargeRadius: 11,
    rowPadY: 8,
    rowPadRight: 14,
    rowGap: 12,
    rowGapLarge: 14,
    bodyGapLarge: 2,
    labelGap: 7,
    labelGapLarge: 8,
    labelTracking: 0.2,
    pageGap: 22,
    pageGapLarge: 26,
    pageBottomPad: 40,
    navGap: 10,
    bottomEdge: 150,
    hardEdgeOverhang: 6,
    edgeShowDistance: 12,
    noticeGlyph: 19,
    noticeGlyphTop: 1,
    badgeHeight: 24,
    badgePadX: 10,
  },
  attachmentChipThumb: 60,
  attachmentChipMaxWidth: 200,
  attachmentChipIconWrap: 22,
  attachmentChipRemoveBadge: 20,
  attachmentChipRemoveBadgeHitSlop: 10,
  floatingHeader: {
    topGap: 0,
    sidePad: 16,
    height: 56,
    orbHeight: 44,
    actionsWidth: 88,
    dividerHeight: 20,
    pillMaxWidth: 190,
    pulseInset: 5,
    pulseWidth: 2,
    pulseRest: 0.28,
  },
  emptyState: {
    auraSize: 360,
    auraStops: [
      { offset: 0, opacity: 0.36 },
      { offset: 0.28, opacity: 0.31 },
      { offset: 0.56, opacity: 0.19 },
      { offset: 0.61, opacity: 0.17 },
      { offset: 0.67, opacity: 0.125 },
      { offset: 0.78, opacity: 0.052 },
      { offset: 0.89, opacity: 0.018 },
      { offset: 1, opacity: 0 },
    ],
    auraStrength: { light: 1, dark: 0.8 },
    gap: 20,
    greetingStyle: { fontSize: 30, lineHeight: 36, letterSpacing: -0.8 },
    maxTopGap: 194,
    fadeGap: 12,
    crowdedTopShare: 0.25,
    // With the keyboard up or the attach panel open the hero shrinks.
    compact: { gap: 14, textGap: 2, maxTopGap: 126 },
  },
  tile: { lg: { size: 84, radius: 26, bear: 48 }, sm: { size: 60, radius: 19, bear: 34 } },
  drawerState: {
    iconSize: 26,
    gap: 14,
    padX: 28,
    actionWidth: 74,
    actionGap: 6,
    skeletonRowHeight: 14,
    skeletonSectionHeight: 18,
    skeletonLabelHeight: 10,
    textGap: 4,
    emptyGap: 16,
    actionTop: 4,
    bottomPad: 24,
  },
  searchHit: { insetX: 6, padY: 8, radius: 14, bleedX: 10, contextAbove: 142 },
  searchField: {
    height: 40,
    padLeft: 14,
    padRight: 6,
    padRightClear: 10,
    gap: 8,
    icon: 18,
    disabledOpacity: 0.55,
    ax: { height: 56, padX: 16, gap: 10, icon: 26, maxTextScale: 1.8235 },
  },
  chatNotice: {
    insetX: 16,
    padX: 24,
    gap: 16,
    tileSize: 64,
    tileRadius: 20,
    iconSize: 28,
    textGap: 6,
    actionsGap: 2,
    actionsTop: 4,
    actionPadX: 28,
    composerRoom: 140,
  },
  tag: { regular: { height: 20, padX: 6, radius: 6 }, large: { height: 34, padX: 9, radius: 9 } },
  pillToggle: {
    height: 32,
    padLeftOn: 7,
    padLeftOff: 9,
    padRight: 12,
    gap: 6,
    glyphDisc: 20,
    large: { height: 44, padLeftOn: 8, padLeftOff: 12, padRight: 16, gap: 8, glyphDisc: 28, glyph: 19, maxTextScale: 1.6 },
  },
  composerCard: {
    radius: 28,
    padTop: 13,
    padRight: 10,
    padBottom: 11.5,
    padLeft: 18,
    gap: 13,
    sidePad: 12,
    buttonSize: 40,
    barGap: 8,
    jumpGap: 10,
    floatGap: 9,
    hintGap: 12,
    hint: { height: 34, padY: 6, padLeft: 12, padRight: 14, gap: 6, glyph: 15 },
    sendStroke: 2.4,
    stopGlyph: 14,
    stopGlyphRadius: 4,
    dropRing: 4,
    dropBorder: 2,
    frameBorder: 1,
    disclaimerGapTop: 6,
    disclaimerGapBottom: 4,
    maxWidth: 672,
    editStrip: { gap: 6, pullTop: 6, pullRight: 4 },
    ax: { buttonSize: 52, plusGlyph: 28, sendGlyph: 26, padTopGrow: 2, gapGrow: 1 },
  },
  attachStrip: {
    radius: 24,
    pad: 8,
    gap: 8,
    tile: 72,
    tileRadius: 16,
    removeSize: 28,
    removeInset: 4,
    badge: 20,
    sentTile: 64,
    sentRadius: 14,
    ringSize: 40,
    ringStroke: 3,
    fileRowWidth: 200,
    fileIconBox: 40,
    removeHit: 44,
    invalidPhotoWidth: 84,
    invalidBorder: 2,
    badgeInset: 5,
    reasonGap: 5,
    metaGap: 6,
    reason: { padBottom: 10, gap: 6, padLeft: 4, glyph: 15, stroke: 2.2 },
    fileRow: { padLeft: 12, padRight: 8, sentPadLeft: 10, sentPadRight: 14, padY: 8, gap: 10, iconRadius: 10, glyph: 19, glyphStroke: 1.9, textGap: 1, sentTextGap: 3 },
  },
  attachPanel: {
    radius: 30,
    pad: 10,
    gap: 8,
    tileHeight: 88,
    tileRadius: 22,
    cardRadius: 22,
    tilePadY: 10,
    tilePadX: 6,
    tileGap: 8,
    labelMinScale: 0.6,
    rowBodyGap: 1,
    rowGlyph: 17,
    maxHeightRatioLarge: 0.32,
    notice: { gap: 6, padX: 8, padTop: 4, glyph: 15 },
  },
  photoViewer: { buttonSize: 44, maxZoom: 5, doubleTapZoom: 2.5, dismissDistance: 120, dismissVelocity: 900, sideInset: 16 },
  consent: {
    sidePad: 16,
    heroTopGap: 6,
    heroToCards: 18,
    heroGap: 12,
    headlineGap: 6,
    promiseGap: 10,
    cardRadius: 22,
    cardPadY: 16,
    cardPadLeft: 14,
    cardPadRight: 16,
    cardPadBottom: 14,
    cardGap: 14,
    iconBox: 48,
    iconRadius: 15,
    panelMargin: 14,
    panelRadius: 16,
    panelPad: 14,
    panelGap: 12,
    linkGap: 4,
    linkIcon: 15,
    textGap: 2,
    titleGap: 10,
    titleSwitchPad: 4,
    detailsGap: 1,
    detailsTop: 6,
    footerTopPad: 20,
    footerGap: 6,
    edgeHeight: 40,
    topEdgeExtra: 56,
    errorGap: 8,
    errorPadX: 6,
    errorPadBottom: 6,
    errorIconTop: 1,
    linksGap: 10,
    linksRowGap: 2,
    linksPadTop: 4,
    linkHitSlop: { top: 10, bottom: 16, left: 5, right: 5 },
    ax: {
      referenceScale: 1.8235,
      contentGap: 22,
      topGap: 10,
      headlineGap: 10,
      headlineTracking: 0.2,
      cardPad: 18,
      cardGap: 12,
      iconBox: 56,
      iconRadius: 17,
      iconGlyph: 28,
      detailsGap: 2,
      chevron: 24,
      errorIcon: 32,
      headline: { fontSize: 40, lineHeight: 48 },
      subtitle: { fontSize: 31, lineHeight: 38 },
      title: { fontSize: 31, lineHeight: 38 },
      summary: { fontSize: 28, lineHeight: 34 },
      details: { fontSize: 25, lineHeight: 31 },
      footerGap: 4,
    },
  },
  launchOutline: { pillWidth: 124, cardHeight: 99, cardBottomGap: 28 },
  welcome: {
    sidePad: 16,
    heroLift: 104,
    heroGap: 28,
    buttonLift: 16,
    headline: { fontSize: 34, lineHeight: 41, letterSpacing: -0.9 },
    headlineMaxScale: 1.76,
  },
  codeBlock: {
    radius: 18,
    headPadLeft: 14,
    headPadRight: 12,
    headPadY: 8,
    copyHeight: 24,
    copyGap: 5,
    copyIcon: 14,
    copyStroke: 1.8,
    bodyPadX: 14,
    bodyPadY: 12,
    lineHeight: 19,
    fadeWidth: 64,
    ax: { fontSize: 22, lineHeight: 32, bodyPadX: 16, headPadLeft: 16, headPadRight: 14, headPadY: 10 },
  },
  thinkingPill: { height: 30, padLeft: 10, padRight: 12 },
  replyNotice: { radius: 18, iconCircle: 32, actionInset: 42 },
  replyNoticeBody: { padY: 12, padLeft: 14, padRight: 12, gap: 12, glyphGap: 10, textTop: 6, textGap: 2, actionGap: 8, glyph: 17 },
  reasoningRule: { marginLeft: 17, paddingLeft: 13 },
  sourceChip: { height: 30, padLeft: 8, padRight: 10, moreInset: 9, gap: 4 },
  thinkingSteps: {
    indent: 8,
    mark: 20,
    markGap: 12,
    rail: 1.5,
    railTop: 4,
    titleHeight: 20,
    stepGap: 14,
    bodyTop: 4,
    bodyGap: 6,
    bodyLineHeight: 19,
    rise: 8,
    stagger: 40,
  },
  replyAx: { actionBoxWidth: 52, actionBoxHeight: 48, actionIcon: 26, actionGap: 10, replyGap: 18 },
  messageActions: { gap: 2, pull: -9, stroke: 1.75, labelGap: 8 },
  userBubble: { maxWidth: 300, radius: 22, padX: 16, padY: 11, editRing: 2 },
  thread: { topGap: 12, turnGap: 18, userActionsGap: 4, partGap: 12, attachmentsGap: 10, showMoreGap: 6 },
  markdownTable: { radius: 14, padX: 12, padY: 8, fadeWidth: 44, rule: 0.5 },
  markdownQuote: { barWidth: 3, gap: 12 },
  themeMenu: { width: 220, edgeInset: 12, dropOffset: 12 },
  actionSheet: { rowHeight: 56, sideInset: 8, bottomInset: 34, gap: 8, radius: 26 },
  actionSheetMessage: { padTop: 14, padBottom: 12, padX: 20, gap: 2 },
  factSheet: { padX: 14, padBottom: 16, gap: 14, fieldMinHeight: 52, fieldRadius: 16, fieldPadLeft: 16, fieldPadRight: 12, fieldGap: 8, clearHitSlop: 10 },
  menu: {
    width: 250,
    itemHeight: 44,
    itemPadX: 16,
    itemPadY: 11,
    iconSize: 19,
    iconStroke: 1.9,
    radius: 22,
    groupGap: 8,
    titleMinHeight: 34,
    titlePadY: 6,
    checkWidth: 18,
    checkGap: 10,
    previewGap: 10,
    nearGap: 8,
    scaleFrom: 0.9,
    backdropBlur: 24,
    maxTextScale: 2,
    sideInset: 8,
  },
  iconButton: {
    defaultIconSize: 22,
    circle: {
      size: 32,
      sizeLarge: 44,
      glyph: 18,
      glyphGrowLarge: 4,
      stroke: 2.2,
    },
  },
  alertDialog: {
    widthRatio: 0.7,
    widthMin: 290,
    widthMax: 420,
    cornerRadius: 34,
    padding: 16,
    blockPaddingTop: 6,
    blockPaddingX: 4,
    blockPaddingBottom: 18,
    blockGap: 6,
    buttonHeight: 48,
    buttonGap: 8,
    field: { height: 44, radius: 14, padLeft: 14, padRight: 10, gap: 8, gapAbove: 16, gapBelow: 22 },
  },
  button: {
    heightLarge: 50,
    heightNav: 44,
    heightMedium: 34,
    largePaddingX: 20,
    navPaddingX: 18,
    mediumPaddingX: 14,
    gap: 6,
    iconLarge: 18,
    iconMedium: 15,
    spinnerLarge: 20,
    ax: { minHeight: 56, padY: 12, wrapRadius: 28 },
  },
  attachTile: { orbDiameter: 64 },
  excerptMenu: {
    spotlightRadius: 14,
    spotlightPadding: 2,
    dimBlurIntensity: 2,
    glowReach: 26,
    rimWidth: 1.5,
    coneFadeStop: 0.52,
  },
  glassToolbar: {
    radius: 999,
    height: 46,
    padX: 4,
    padY: 1,
    actionPadX: 12,
    actionRadius: 999,
    dividerInsetY: 12,
    anchorGap: 8,
    pageWidth: 38,
    pageIcon: 17,
    tint: {
      light: "rgba(255,255,255,0.70)",
      dark: "rgba(58,58,60,0.70)",
    },
  },
  glassOrb: {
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
  },
};
// Sheet geometry — iOS 27 floating card: inset from the display edge, capsule-continuous corners (looser at the bottom to hug the display curve), pill grabber, dimmed scrim. Dismiss when drag > distance OR velocity > threshold.
export const sheetPrimitive = {
  offscreenTranslateY: 800,
  scrimBlurIntensity: 14,
  dismissDistanceThreshold: 120,
  dismissVelocityThreshold: 1000,
  upwardRubberBandFactor: 0.3,
  detentProjection: 0.1, // seconds of release velocity added to the drop point when picking the nearest detent
  insetMargin: 6,
  cornerRadiusTop: 34,
  cornerRadiusBottom: 58,
  // .q-grabber: 40×5, 8 under the card's top edge and 14 above the head; drawn only on a sheet that can be resized.
  grabberWidth: 40,
  grabberHeight: 5,
  grabberTopOffset: 8,
  grabberGap: 14,
  // .q-sheet-head: at least 36 tall (the 32pt circle and its title), 16 in from the card's sides.
  headMinHeight: 36,
  headInsetX: 16,
  headTop: 14, // where the head starts on a sheet with no grabber

} as const;

// The model sheet's own measurements (design/v2/30-model.html), in two tiers: the regular one and the one Dynamic Type
// at AX3 draws. Both live here so the sheet never carries a bare number; `isLargeText` picks the tier.
interface ModelSheetMetrics {
  filterHeight: number; // a filter chip
  filterPadX: number;
  filterGap: number;
  filterIcon: number;
  inUsePad: number; // inside the In use card
  inUseGap: number;
  capabilityHeight: number; // the chips under the description
  capabilityPadX: number;
  capabilityIcon: number;
  rowGap: number; // tile to text
  rowLogoTop: number; // the tile's drop when a stacked row aligns to the top
  rowPadTop: number;
  rowPadBottom: number;
  rowBodyGap: number; // the name line, the facts and the description
  nameGap: number; // the name to its tags
  factsGap: number; // between the facts on a row's trailing edge
  factIcon: number; // the eye of "sees images"
  factLabelGap: number; // the eye to its words, where they are spelled out
  capabilityGap: number; // inside an In use chip
  capabilityRowGap: number; // between the In use chips
  filterInnerGap: number; // inside a filter chip
  rowMinHeight: number;
  chipHeight: number; // a size chip on a family card, its minimum: the label grows it
  chipPadX: number;
  chipGlyph: number; // the check, spinner, warning or arrow inside a chip, and a footnote's glyph (13; 14 for a note)
  noteGlyph: number;
  chipProgressWidth: number; // the bar inside a downloading chip
  chipProgressHeight: number;
  listGap: number; // between groups in the scrolling list
  sectionGap: number; // label to its card
}
export const modelSheetMetrics: Record<"regular" | "accessibility", ModelSheetMetrics> = {
  regular: {
    filterHeight: 32,
    filterPadX: 12,
    filterGap: 8,
    filterIcon: 15,
    inUsePad: 16,
    inUseGap: 12,
    capabilityHeight: 28,
    capabilityPadX: 11,
    capabilityIcon: 14,
    rowGap: 12,
    rowLogoTop: 0,
    rowPadTop: 8,
    rowPadBottom: 8,
    rowBodyGap: 2,
    nameGap: 6,
    factsGap: 7,
    factIcon: 15,
    factLabelGap: 6,
    capabilityGap: 4,
    capabilityRowGap: 6,
    filterInnerGap: 6,
    rowMinHeight: 44,
    chipHeight: 28,
    chipPadX: 11,
    chipGlyph: 13,
    noteGlyph: 14,
    chipProgressWidth: 34,
    chipProgressHeight: 4,
    listGap: 14,
    sectionGap: 8,
  },
  accessibility: {
    filterHeight: 48,
    filterPadX: 18,
    filterGap: 10,
    filterIcon: 24,
    inUsePad: 18,
    inUseGap: 14,
    capabilityHeight: 44,
    capabilityPadX: 16,
    capabilityIcon: 22,
    rowGap: 14,
    rowLogoTop: 16,
    rowPadTop: 14,
    rowPadBottom: 16,
    rowBodyGap: 4,
    nameGap: 8,
    factsGap: 16,
    factIcon: 24,
    factLabelGap: 6,
    capabilityGap: 8,
    capabilityRowGap: 8,
    filterInnerGap: 8,
    rowMinHeight: 44,
    chipHeight: 44,
    chipPadX: 16,
    chipGlyph: 20,
    noteGlyph: 22,
    chipProgressWidth: 52,
    chipProgressHeight: 6,
    listGap: 16,
    sectionGap: 10,
  },
};

// Type table for the native selectable reply text: mirrors the Markdown tiers (text-reply, title-2…subhead) so the
// UITextView sets the same sizes, leading and gaps as the React tree it stands in for.
export interface NativeTextStyle {
  fontSize: number;
  lineHeight: number;
  weight: "regular" | "medium" | "semibold" | "bold";
  kern: number;
  spacingAfter: number;
  spacingBefore?: number;
  color: "label" | "secondary";
  markerWidth?: number;
}
const NATIVE_BLOCK_GAP = 12;
const NATIVE_HEADING_TOP = 4;
export const nativeText = {
  codeFontSize: 15,
  blockGap: NATIVE_BLOCK_GAP,
  headingTop: NATIVE_HEADING_TOP,
  listGap: 4,
  styles: {
    body: { fontSize: 17, lineHeight: 24, weight: "regular", kern: -0.43, spacingAfter: NATIVE_BLOCK_GAP, color: "label" },
    // Display math gets a taller line so superscripts clear the line above.
    math: { fontSize: 17, lineHeight: 26, weight: "regular", kern: -0.43, spacingAfter: NATIVE_BLOCK_GAP, color: "label" },
    quote: { fontSize: 17, lineHeight: 24, weight: "regular", kern: -0.43, spacingAfter: NATIVE_BLOCK_GAP, color: "secondary" },
    bullet: { fontSize: 17, lineHeight: 24, weight: "regular", kern: -0.43, spacingAfter: NATIVE_BLOCK_GAP, color: "label", markerWidth: 22 },
    ordered: { fontSize: 17, lineHeight: 24, weight: "regular", kern: -0.43, spacingAfter: NATIVE_BLOCK_GAP, color: "label", markerWidth: 25 },
    heading1: { fontSize: 22, lineHeight: 28, weight: "bold", kern: -0.26, spacingAfter: NATIVE_BLOCK_GAP, spacingBefore: NATIVE_HEADING_TOP, color: "label" },
    heading2: { fontSize: 20, lineHeight: 25, weight: "semibold", kern: -0.45, spacingAfter: NATIVE_BLOCK_GAP, spacingBefore: NATIVE_HEADING_TOP, color: "label" },
    heading3: { fontSize: 17, lineHeight: 22, weight: "semibold", kern: -0.43, spacingAfter: NATIVE_BLOCK_GAP, spacingBefore: NATIVE_HEADING_TOP, color: "label" },
    heading4: { fontSize: 16, lineHeight: 21, weight: "semibold", kern: -0.31, spacingAfter: NATIVE_BLOCK_GAP, spacingBefore: NATIVE_HEADING_TOP, color: "label" },
    heading5: { fontSize: 15, lineHeight: 20, weight: "semibold", kern: -0.23, spacingAfter: NATIVE_BLOCK_GAP, spacingBefore: NATIVE_HEADING_TOP, color: "label" },
    heading6: { fontSize: 15, lineHeight: 20, weight: "semibold", kern: -0.23, spacingAfter: NATIVE_BLOCK_GAP, spacingBefore: NATIVE_HEADING_TOP, color: "secondary" },
  },
} as const satisfies {
  codeFontSize: number;
  blockGap: number;
  headingTop: number;
  listGap: number;
  styles: Record<string, NativeTextStyle>;
};
export type NativeTextStyleKey = keyof typeof nativeText.styles;
// The lifted preview of a sent message is clipped to the bubble's corner (frame: Lift, radius 22).
export const nativeMenu = { bubbleRadius: 22 } as const;

// The italic serif accent word in the onboarding headlines.
export const typeAccent = {
  iosFamily: "Georgia",
  fallbackFamily: "serif",
  letterSpacing: -0.4,
} as const;
