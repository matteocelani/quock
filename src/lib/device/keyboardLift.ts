import { componentLayout } from "@/lib/design/tokens";

// On its own, so the worklet takes one number to the UI thread and not every token.
const MIN_PAD = componentLayout.composer.minBottomPad;

// How far the keyboard lifts the composer: its resting bottom pad gives way to the minimum one (`padGivenBack` in
// useComposerLift), so the composer rises less than the keyboard's height.
export function composerKeyboardLift(keyboardHeight: number, safeBottom: number): number {
  "worklet";
  return keyboardHeight > 0
    ? keyboardHeight - (Math.max(safeBottom, MIN_PAD) - MIN_PAD)
    : 0;
}
