import { componentLayout } from "@/lib/design/tokens";
import { composerKeyboardLift } from "@/lib/device/keyboardLift";

const {
  crowdedTopShare: CROWDED_TOP_SHARE,
  centredTopShare: CENTRED_TOP_SHARE,
} = componentLayout.emptyState;

export interface HeroRoom {
  // Offsets from the screen's top and bottom edges: header bottom down to the composer stack as it rests with a one-line field.
  top: number;
  bottom: number;
  // Where the stack really starts (from the bottom edge): the hero fades out once it would reach under it.
  visibleBottom: number;
  // The share of the free room above the hero: half centres it, less leans it toward the header.
  topShare: number;
}

// What the screen measures; the keyboard's part is read on the UI thread as it moves.
export interface HomeHeroLayout {
  // The header's bottom edge, from the top of the screen.
  top: number;
  // The composer's measured height: hint, panel, strip, card, disclaimer and its bottom pad.
  composerHeight: number;
  // How far the field has grown past one line.
  fieldGrowth: number;
  // The line under the card, which sinks under the keyboard as the composer rises.
  disclaimerHeight: number;
  safeBottom: number;
  // On a table the thread ends at the fold, this far above the window's bottom. The composer rests below it, and only
  // the keyboard brings it back over the thread.
  foldBottom?: number;
  // The attach panel is open over an attachment strip: the hero leans toward the header, clear of the stacked layers.
  isCrowded?: boolean;
}

export interface HomeHeroRoomInput extends HomeHeroLayout {
  // The height the keyboard rises to, and how far it has risen (0 to 1).
  keyboardHeight: number;
  keyboardProgress: number;
}

// 0 full, 1 compact. The keyboard's progress passes 1 while an open keyboard shrinks; the hero has no size past compact.
export function heroCompactness(keyboardProgress: number, isCompact: boolean): number {
  "worklet";
  return isCompact ? 1 : Math.min(Math.max(keyboardProgress, 0), 1);
}

// The room the Home hero centres in, measured to where the composer stack starts.
export function homeHeroRoom({
  top,
  composerHeight,
  fieldGrowth,
  disclaimerHeight,
  keyboardHeight,
  keyboardProgress,
  safeBottom,
  foldBottom = 0,
  isCrowded = false,
}: HomeHeroRoomInput): HeroRoom {
  "worklet";
  const lift =
    keyboardHeight > 0
      ? composerKeyboardLift(keyboardHeight, safeBottom) - disclaimerHeight
      : 0;
  const visibleBottom = composerHeight + keyboardProgress * lift;
  const topShare = isCrowded ? CROWDED_TOP_SHARE : CENTRED_TOP_SHARE;
  return {
    top,
    bottom: Math.max(visibleBottom - fieldGrowth - foldBottom, 0),
    visibleBottom: Math.max(visibleBottom, foldBottom),
    topShare,
  };
}
