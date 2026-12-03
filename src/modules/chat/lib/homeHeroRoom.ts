import { componentLayout } from "@/lib/design/tokens";

export interface HeroRoom {
  // Offsets from the screen's top and bottom edges: header bottom down to the composer stack as it rests with a one-line field.
  top: number;
  bottom: number;
  // Where the stack really starts (from the bottom edge): the hero fades out once it would reach under it.
  visibleBottom: number;
  // The share of the free room above the hero: half centres it, less leans it toward the header.
  topShare: number;
}

export interface HomeHeroRoomInput {
  // The header's bottom edge, from the top of the screen.
  top: number;
  // The composer's measured height: hint, panel, strip, card, disclaimer and its bottom pad.
  composerHeight: number;
  // How far the field has grown past one line.
  fieldGrowth: number;
  // 0 while the keyboard is down.
  keyboardHeight: number;
  safeBottom: number;
  // The attach panel is open over an attachment strip: the hero leans toward the header, clear of the stacked layers.
  isCrowded?: boolean;
}

// How far the keyboard lifts the composer: its resting bottom pad gives way to the minimum one (ComposerView's keyboard
// offset), so the composer rises less than the keyboard's height.
export function composerKeyboardLift(keyboardHeight: number, safeBottom: number): number {
  const minPad = componentLayout.composer.minBottomPad;
  return keyboardHeight > 0 ? keyboardHeight - (Math.max(safeBottom, minPad) - minPad) : 0;
}

// The room the Home hero centres in, measured to where the composer stack starts.
export function homeHeroRoom({
  top,
  composerHeight,
  fieldGrowth,
  keyboardHeight,
  safeBottom,
  isCrowded = false,
}: HomeHeroRoomInput): HeroRoom {
  const visibleBottom = composerHeight + composerKeyboardLift(keyboardHeight, safeBottom);
  const layout = componentLayout.emptyState;
  const topShare = isCrowded ? layout.crowdedTopShare : 0.5;
  return { top, bottom: visibleBottom - fieldGrowth, visibleBottom, topShare };
}
