import { radius } from "@/lib/design/tokens/foundation";
import { typeRamp } from "@/lib/design/tokens/type";

export const consent = {
  sidePad: 16,
  heroTopGap: 6,
  heroToCards: 18,
  heroGap: 12,
  headlineGap: 6,
  promiseGap: 10,
  cardRadius: radius.card,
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
  // Drops the title to the switch's centre line.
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
  // Grows the links' touch area to 44pt without reaching into the button above.
  linkHitSlop: { top: 10, bottom: 16, left: 5, right: 5 },
  // AX3 stacks the layout; these frame values continue to scale beyond it.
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
} as const;

export const welcome = {
  sidePad: 16,
  heroLift: 104,
  heroGap: 28,
  buttonLift: 16,
  headline: { ...typeRamp.largeTitle, letterSpacing: -0.9 },
  // Stops at 60pt, as iOS's Large Title does at AX5.
  headlineMaxScale: 1.76,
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
  greetingStyle: { fontSize: 30, lineHeight: 36, letterSpacing: -0.8 },
  maxTopGap: 194,
  fadeGap: 12,
  crowdedTopShare: 0.25,
  // The keyboard or attach panel shrinks the hero.
  compact: { gap: 14, textGap: 2, maxTopGap: 126 },
} as const;

// Home's header and composer as bare shapes for the native launch outline.
export const launchOutline = {
  pillWidth: 124,
  cardHeight: 99,
  cardBottomGap: 28,
} as const;
