import { iconSize, radius } from "@/lib/design/tokens/foundation";

export const consent = {
  sidePad: 16,
  heroTopGap: 6,
  heroToCards: 18,
  heroGap: 12,
  cardRadius: radius.card,
  cardPadY: 16,
  cardPadLeft: 14,
  cardPadRight: 16,
  cardPadBottom: 14,
  iconBox: 48,
  iconRadius: 15,
  panelMargin: 14,
  panelRadius: 16,
  panelPad: 14,
  panelGap: 12,
  // Drops the title to the switch's centre line.
  titleSwitchPad: 4,
  detailsGap: 1,
  detailsTop: 6,
  footerTopPad: 20,
  edgeHeight: 40,
  topEdgeExtra: 56,
  errorPadX: 6,
  errorPadBottom: 6,
  errorIconTop: 1,
  linksPadTop: 4,
  // Grows the links' touch area to 44pt without reaching into the button above.
  linkHitSlop: { top: 10, bottom: 16, left: 5, right: 5 },
  // AX3 stacks the layout; these frame values continue to scale beyond it.
  ax: {
    referenceScale: 1.8235,
    contentGap: 22,
    topGap: 10,
    headlineTracking: 0.2,
    cardPad: 18,
    cardGap: 12,
    iconBox: 56,
    iconRadius: 17,
    iconGlyph: iconSize["3xl"],
    detailsGap: 2,
    chevron: iconSize["2xl"],
    errorIcon: 32,
    headline: { fontSize: 40, lineHeight: 48 },
    subtitle: { fontSize: 31, lineHeight: 38 },
    title: { fontSize: 31, lineHeight: 38 },
    summary: { fontSize: 28, lineHeight: 34 },
    details: { fontSize: 25, lineHeight: 31 },
  },
} as const;

export const welcome = {
  sidePad: 16,
  heroLift: 104,
  heroGap: 28,
  buttonLift: 16,
  headlineTracking: -0.9,
} as const;

export const emptyState = {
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
  // The same light reads stronger on black, so Dark draws less.
  auraStrength: { light: 1, dark: 0.8 },
  gap: 20,
  textGap: 4,
  greetingStyle: { fontSize: 30, lineHeight: 36, letterSpacing: -0.8 },
  maxTopGap: 194,
  fadeGap: 12,
  centredTopShare: 0.5,
  crowdedTopShare: 0.25,
  // The keyboard or attach panel shrinks the hero.
  // greetingTracking draws the greeting as wide as iOS tracks title2 by itself: a spacing that moves has to end on a number.
  compact: { gap: 14, textGap: 2, maxTopGap: 126, greetingTracking: -0.03 },
} as const;

// Home's header and composer as bare shapes for the native launch outline.
export const launchOutline = {
  pillWidth: 124,
  cardHeight: 99,
  cardBottomGap: 28,
} as const;
