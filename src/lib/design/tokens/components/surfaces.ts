import { userBubble } from "@/lib/design/tokens/components/conversation";
import { iconSize, radius, size } from "@/lib/design/tokens/foundation";

export const toast = {
  insetX: 16,
  minHeight: 56,
  gap: 12,
  padLeft: 16,
  // The action pill hugs the trailing edge.
  padRight: 8,
  padRightBare: 16,
  padY: 10,
  iconSize: iconSize.xl,
  textGap: 1,
  stacked: {
    radius: 30,
    padTop: 18,
    padRight: 16,
    padBottom: 16,
    padLeft: 18,
    gap: 14,
    headGap: 12,
    iconSize: 26,
    iconTop: 4,
  },
  // Keeps the pill below the FloatingHeader orb row.
  topOffset: 8,
  // A toast comes up out of its own place from this size; the press spring carries it a few points past full size.
  arriveScale: 0.85,
  swipeDismissDistance: 24,
} as const;

export const menu = {
  width: 250,
  itemHeight: 44,
  itemPadX: 16,
  // Keeps the 44pt row at one body line while leaving air as text grows.
  itemPadY: 11,
  iconSize: 19,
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
  // The clear glass a sheet's scrim already darkens, so a menu opened over a sheet does not dim twice.
  backdropTint: { light: "rgba(255,255,255,0.65)", dark: "rgba(58,58,60,0.65)" },
  sideInset: 8,
} as const;

// The menu opens under the row's value and pulls inside its trailing edge.
export const themeMenu = { width: 220, edgeInset: 12 } as const;

// The dim spares the pressed block through a spread shadow around a rounded hole.
export const excerptMenu = {
  // Slightly looser than the unit's corner so the cutout reads as a halo.
  spotlightRadius: 14,
  spotlightPadding: 2,
  // Above this faint blur the surround reads as frosted.
  dimBlurIntensity: 2,
  glowReach: 26,
  rimWidth: 1.5,
  coneFadeStop: 0.52,
} as const;

// iOS 27 inset-grouped list geometry.
export const listSection = {
  brandGlyph: 17,
  // The solid X mark is smaller so its weight matches the outlined brand marks beside it.
  brandGlyphX: 15,
  bearGlyph: 20,
  cardRadius: radius.card,
  // Outlines and separators sit inside the row pitch, as the frames draw them.
  stroke: 1,
  insetX: 16,
  rowHeightRegular: 52,
  iconTile: 30,
  iconTileRadius: 9,
  iconGlyph: 17,
  rowPadY: 8,
  // Leaves the chevron optically inside the card edge.
  rowPadRight: 14,
  rowGap: 12,
  labelGap: 7,
  labelTracking: 0.2,
  pageGap: 22,
  pageBottomPad: 40,
  navGap: 10,
  bottomEdge: 150,
  // In a card, which has no home indicator to clear: about one row.
  cardBottomEdge: 60,
  hardEdgeOverhang: 6,
  edgeShowDistance: 12,
  // The bare info glyph sits 1pt down to align with the first line.
  noticeGlyph: 19,
  noticeGlyphTop: 1,
  // A value badge has a floor but grows with its text.
  badgeHeight: 24,
  badgePadX: 10,
  textViewPadY: 12,
  // The instruction card is a roomy text view even when the wording is short.
  textViewMinHeight: 132,
  // bodyGap is a floor under the row's own title-to-line gap.
  // On a page narrower than narrowPage (the book's Settings card) a row gives its words the icon's and the switch's room.
  ax: { iconTile: 40, iconTileRadius: 11, iconGlyph: 23, rowPadY: 14, rowGap: 14, bodyGap: 2, labelGap: 8, pageGap: 26, narrowPage: 340 },
} as const;

// The capsule chip: md toggles a filter, sm states a fact, xs is a label-only filter a level under a search field; ax is
// the accessibility frame's (an xs label wraps inside its capsule there).
export const chip = {
  md: { height: 32, padX: 12, gap: 6, icon: 15, ax: { height: 48, padX: 18, gap: 8, icon: iconSize["2xl"] } },
  xs: { height: 28, padX: 8, ax: { height: 48, padY: 7 } },
  // Tracking keeps every fact of the In use chips on one line.
  sm: { height: 28, padX: 11, gap: 4, icon: iconSize.sm, tracking: -0.3, ax: { height: 44, padX: 16, gap: 8, icon: 22 } },
} as const;

// A text link: the line lifted toward the 44pt minimum target, so it stays quiet yet easy to hit.
// The glyph follows the text's size; its gaps (3 beside a footnote, 4 beside a subhead) are drawn so, 3 off the scale.
export const link = {
  footnote: { glyph: 13, glyphGap: 3 },
  subhead: { glyph: 15, glyphGap: 4 },
  hitSlop: { top: 10, bottom: 10, left: 4, right: 4 },
  ax: { glyph: iconSize.xl },
} as const;

// Row presets over ListRow: a card row stands alone on a raised card; a sheet's rows start at its 14pt inset.
export const row = {
  sheetInsetX: 14,
  // Title to its line in a card or fact row: drawn at 1, off the space scale.
  lineGap: 1,
  list: { sm: { minHeight: 48 }, lg: { padY: 12, bodyGap: 2 } },
  card: { sm: { minHeight: 52, padY: 8 }, md: { minHeight: 60, padY: 12 } },
  fact: { minHeight: 56 },
} as const;

// AI Data's status card: the washed 44pt tile, then the headline over its line.
export const aiDataStatus = {
  tile: 44,
  tileRadius: 13,
  glyph: 22,
  padY: 14,
  // Headline to its line: drawn at 1, off the space scale.
  lineGap: 1,
} as const;

export const tile = {
  lg: { size: 84, radius: 26, bear: 48 },
  // A screen state's quiet tile, flat on the tertiary fill.
  md: { size: 64, radius: 20 },
  sm: { size: 60, radius: 19, bear: 34 },
} as const;

export const photoViewer = {
  maxZoom: 5,
  doubleTapZoom: 2.5,
  dismissDistance: 120,
  dismissVelocity: 900,
  barFadeMs: 160,
  subtitleOpacity: 0.7,
  // The black never fades below this mid-drag, so the photo keeps its contrast while the chat shows through.
  backdropMinOpacity: 0.25,
  // How far a drag down has to travel before the black has fully let go of the chat behind it.
  backdropFadeDistance: 400,
  // A pinch may shrink the photo this far while the fingers are down; it springs back to fit on release.
  minPinchScale: 0.6,
  // At rest a drag is a dismiss: the photo follows the finger down fully and sideways only this much.
  dismissDragSideways: 0.4,
} as const;

export const factSheet = {
  padX: 14,
  padBottom: 16,
  gap: 14,
  fieldMinHeight: 52,
  fieldRadius: 16,
  fieldPadLeft: 16,
  fieldPadRight: 12,
  fieldGap: 8,
} as const;

// iOS 27 alert geometry: capsule-continuous card with full-width stacked buttons.
export const alertDialog = {
  widthRatio: 0.7,
  widthMin: 290,
  // A prompt needs a comfortable rewriting measure; the kit's fixed 300pt alert reads cramped here.
  widthMax: 420,
  cornerRadius: radius.sheet,
  padding: 16,
  blockPaddingTop: 6,
  blockPaddingX: 4,
  blockPaddingBottom: 18,
  // Stock mt-* tiers miss this gap at the 14px rem.
  blockGap: 6,
  buttonHeight: 48,
  // gap-2 renders 7px at the 14px rem, so the exact point gap lives here.
  buttonGap: 8,
  field: {
    height: 44,
    radius: radius.field,
    padLeft: 14,
    padRight: 10,
    gap: 8,
    gapAbove: 16,
    gapBelow: 22,
  },
} as const;

// A card of choices and a separate Cancel card, without a grabber. lg is Settings' (20pt choices under a title), md a
// conversation's (body-size choices, rounded a step further).
export const actionSheet = {
  rowHeight: 56,
  // Regular width: the iPhone's cards, centred instead of at the foot.
  centredWidth: size.phoneCard,
  sideInset: 8,
  bottomInset: 34,
  gap: 8,
  lg: { radius: 26, rowPadX: 14, message: { padTop: 14, padBottom: 12, padX: 20, gap: 2 } },
  md: { radius: 28, rowPadX: 21, message: { padTop: 16, padBottom: 14, padX: 21, gap: 2 } },
} as const;

// The lifted preview of a sent message is clipped to the bubble's corner.
export const nativeMenu = { bubbleRadius: userBubble.radius } as const;

// iOS 27 floating card geometry. Dismiss when drag distance or release velocity passes its threshold.
export const sheetPrimitive = {
  scrimBlurIntensity: 14,
  dismissDistanceThreshold: 120,
  dismissVelocityThreshold: 1000,
  upwardRubberBandFactor: 0.3,
  // Seconds of release velocity added to the drop point when picking the nearest detent.
  detentProjection: 0.1,
  insetMargin: 6,
  cornerRadiusTop: radius.sheet,
  cornerRadiusBottom: 58,
  grabberWidth: 40,
  grabberHeight: 5,
  grabberTopOffset: 8,
  grabberGap: 14,
  headMinHeight: 36,
  headInsetX: 16,
  headTop: 14,
  // A sheet page's list fading into the card under its header and at its foot.
  edgeFade: { top: 24, bottom: 56 },
} as const;
