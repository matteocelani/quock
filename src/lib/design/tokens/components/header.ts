import { space } from "@/lib/design/tokens/foundation";

// Three floating controls at the top of the chat screen.
export const floatingHeader = {
  topGap: 0,
  sidePad: 16,
  // The thread starts this far below the safe area, under the orb row and its breathing gap.
  height: 56,
  // Applied numerically because w-11/h-11 render 38.5 under the 14px rem.
  orbHeight: 44,
  // The leading slot matches the More | New chat capsule so the model pill stays centred; it gives way to a long name.
  actionsWidth: 88,
  // The least air between the pill and its neighbours: the widest step that keeps "Apple Intelligence" whole at 390pt.
  gap: space[6],
  dividerHeight: 20,
  dividerWidth: 0.5,
  // The model pill: glyph, name and chevron.
  pill: { gap: 7, padLeft: 16, padRight: 14 },
  pulseInset: 5,
  pulseWidth: 2,
  pulseRest: 0.28,
  pulsePeak: 0.6,
  pulseDuration: 1100,
} as const;
