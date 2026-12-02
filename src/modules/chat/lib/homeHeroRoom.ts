import { componentLayout } from "@/lib/design/tokens";

export interface HeroRoom {
  // Offsets from the screen's top and bottom edges: header bottom down to the composer stack as it rests with a one-line field.
  top: number;
  bottom: number;
  // Where the stack really starts (from the bottom edge): the hero fades out once it would reach under it.
  visibleBottom: number;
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
}

// How far the keyboard lifts the composer: its resting bottom pad gives way to the minimum one (ComposerView's keyboard
// offset), so the composer rises less than the keyboard's height.
export function composerKeyboardLift(keyboardHeight: number, safeBottom: number): number {
  const minPad = componentLayout.composer.minBottomPad;
  return keyboardHeight > 0 ? keyboardHeight - (Math.max(safeBottom, minPad) - minPad) : 0;
}

// The room the Home hero centres in, measured to where the composer stack starts.
export function homeHeroRoom({ top, composerHeight, fieldGrowth, keyboardHeight, safeBottom }: HomeHeroRoomInput): HeroRoom {
  const visibleBottom = composerHeight + composerKeyboardLift(keyboardHeight, safeBottom);
  return { top, bottom: visibleBottom - fieldGrowth, visibleBottom };
}
