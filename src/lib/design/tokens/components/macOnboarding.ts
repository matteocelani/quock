// Measures of the Mac's first run and its sign-in sheets (design/v2/mac.css, .qm-first). Imported directly, never
// through the index: no other build carries them.

import { macComposer } from "@/lib/design/tokens/components/mac";
import { iconSize, space } from "@/lib/design/tokens/foundation";

export const macFirstRun = {
  column: 440,
  bodyGap: space[28],
  titleGap: space[4],
  // The frame's light is 220 across and its softest ring reaches a fifth further.
  bear: { size: 64, radius: 18, glyph: 36, aura: 264, bottom: space[16], shadow: macComposer.shadow },
  buttons: { width: 200, gap: space[8] },
  foot: { top: space[14], gap: space[6], dot: 2 },
  errorTop: space[12],
  linkSlop: { top: space[4], bottom: space[4], left: space[4], right: space[4] },
} as const;

export const macFinding = {
  height: 52,
  padX: space[14],
  gap: space[12],
  textGap: space[2],
  glyph: iconSize.xl,
  check: iconSize.md,
  radius: 12,
} as const;

export const macPromise = { spacing: 22, gap: space[14], textGap: space[2], textMax: 366 } as const;

export const macSignIn = {
  width: 380,
  consentWidth: 480,
  textTop: space[4],
  footTop: space[20],
  gap: space[8],
  spinner: iconSize.md,
} as const;
