// Three floating controls at the top of the chat screen.
export const floatingHeader = {
  topGap: 0,
  sidePad: 16,
  // The thread starts this far below the safe area, under the orb row and its breathing gap.
  height: 56,
  // Applied numerically because w-11/h-11 render 38.5 under the 14px rem.
  orbHeight: 44,
  // The leading slot matches the More | New chat capsule so the model pill stays centred.
  actionsWidth: 88,
  dividerHeight: 20,
  pillMaxWidth: 190,
  pulseInset: 5,
  pulseWidth: 2,
  pulseRest: 0.28,
} as const;
