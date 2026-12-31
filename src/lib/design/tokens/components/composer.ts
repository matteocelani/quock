import { iconSize, radius, size, strokeWidth } from "@/lib/design/tokens/foundation";
import { glassOrb } from "@/lib/design/tokens/components/controls";
import { typeRamp } from "@/lib/design/tokens/type";

export const composer = {
  inputFontSize: typeRamp.body.fontSize,
  // Shared with the maxLines calculation.
  inputLineHeight: typeRamp.body.lineHeight,
  inputPaddingY: 8,
  // Used without a home-indicator safe area and while the keyboard is open.
  minBottomPad: 8,
  orbSize: 38,
  // Applied numerically because py-2.5 renders 8.75 under the 14px rem.
  orbRowPaddingY: 10,
} as const;

export const composerCard = {
  radius: 28,
  // iOS adds a line's extra leading above the text, so the top is 1pt tighter than the frames' CSS.
  padTop: 13,
  padRight: 10,
  padBottom: 11.5,
  padLeft: 18,
  gap: 13,
  sidePad: 12,
  barGap: 8,
  jumpGap: 10,
  floatGap: 9,
  hintGap: 12,
  hint: { height: 34, padY: 6, padLeft: 12, padRight: 14, gap: 6, glyph: 15 },
  sendGlyph: iconSize.xl,
  stopGlyph: 14,
  stopGlyphRadius: 4,
  dropRing: 4,
  dropBorder: 2,
  // The frames' resting border is already included in the paddings above.
  frameBorder: 1,
  disclaimerGapTop: 6,
  disclaimerGapBottom: 4,
  maxWidth: 672,
  // How far a pull on the card travels down before it puts the keyboard away, and sideways before it gives up.
  pullActivateY: 16,
  pullFailX: 16,
  // Pulled up and right so the editing strip's close glyph sits in the card's corner.
  editStrip: { gap: 6, pullTop: 6, pullRight: 4 },
  ax: { padTop: 15, gap: 14, sendGlyph: 26 },
} as const;

export const attachPanel = {
  radius: 30,
  // On regular width the panel keeps the iPhone's width at the composer's leading edge.
  maxWidth: { compact: "100%", regular: size.phoneCard },
  pad: 10,
  gap: 8,
  tileHeight: 88,
  tileRadius: 22,
  cardRadius: radius.card,
  // A source tile grows past its base height with the text.
  tilePadY: 10,
  tilePadX: 6,
  tileGap: 8,
  labelMinScale: 0.6,
  rowGlyph: 17,
  // Past this share of the screen, the accessibility panel scrolls.
  ax: { maxHeightRatio: 0.32 },
  notice: { gap: 6, padX: 8, padTop: 4, glyph: 15 },
} as const;

export const attachStrip = {
  radius: 24,
  pad: 8,
  gap: 8,
  tile: 72,
  tileRadius: 16,
  removeSize: 28,
  removeInset: 4,
  // The remove x paints the glass orb's regular tint without its blur, as the frame draws it.
  removeFill: { light: glassOrb.tint.light.regular, dark: glassOrb.tint.dark.regular },
  badge: 20,
  sentTile: 64,
  sentRadius: 14,
  ringSize: 40,
  ringStroke: 3,
  ringTrackOpacity: 0.3,
  fileRowWidth: 200,
  fileIconBox: 40,
  removeHit: size.hitTargetMin,
  // A bad photo's column is wide enough for its two-line reason.
  invalidPhotoWidth: 84,
  invalidBorder: 2,
  badgeInset: 5,
  // The badge's ring is a halo in the surface colour, so it reads against whatever the tile sits on.
  badgeHalo: 1.5,
  reasonGap: 5,
  metaGap: 6,
  reason: { padBottom: 10, gap: 6, padLeft: 4, glyph: 15 },
  fileRow: {
    padLeft: 12,
    padRight: 8,
    sentPadLeft: 10,
    sentPadRight: 14,
    padY: 8,
    gap: 10,
    iconRadius: 10,
    glyph: 19,
    glyphStroke: strokeWidth.row,
    textGap: 1,
    sentTextGap: 3,
  },
} as const;
