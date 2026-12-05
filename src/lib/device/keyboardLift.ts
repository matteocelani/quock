import { componentLayout } from "@/lib/design/tokens";

// How far the keyboard lifts the composer: its resting bottom pad gives way to the minimum one (ComposerView's keyboard
// offset), so the composer rises less than the keyboard's height.
export function composerKeyboardLift(keyboardHeight: number, safeBottom: number): number {
  const minPad = componentLayout.composer.minBottomPad;
  return keyboardHeight > 0 ? keyboardHeight - (Math.max(safeBottom, minPad) - minPad) : 0;
}
