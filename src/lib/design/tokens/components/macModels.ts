// Measures of the Mac's Models window and its download sheet (design/v2/mac.css). Imported directly, never through the
// index: no other build carries them.

import { macSidebar } from "@/lib/design/tokens/components/mac";
import { iconSize, space } from "@/lib/design/tokens/foundation";

// Clears the native toolbar, which lies over the page.
export const macModelsFilter = { top: 60, side: space[20], bottom: space[8], width: 200 } as const;

export const macModelsTable = {
  side: space[12],
  padX: space[8],
  headHeight: 26,
  rowHeight: 32,
  rowsTop: space[4],
  rowsBottom: space[8],
  radius: 6,
  // The system's ring on the row its menu is about.
  targetRing: macSidebar.row.targetRing,
  gap: space[6],
  nameGap: space[8],
  sortGlyph: 10,
  mark: iconSize.md,
  // A logo inside its tile, on a row filled with the accent.
  onAccent: iconSize.xs,
  monogram: { radius: 5, fontSize: 8, lineHeight: 10 },
  eye: iconSize.sm,
  dot: 7,
  column: {
    nameMin: 196,
    // All the room but the name's own: the layout engine adds a minimum to a share, so a 1 to 2 split would starve it.
    goodForShare: 1000,
    parameters: 92,
    quantization: 112,
    size: 84,
    memory: 148,
    images: 56,
    context: 68,
    usage: 116,
    usagePad: 28,
    action: 30,
  },
  // Under these widths of the view a column leaves, the least needed first: what is left no longer fits with the row's button.
  firstColumnFrom: 702,
  secondColumnFrom: 610,
} as const;

export const macDownloads = {
  bottom: 16,
  rowHeight: 44,
  padX: space[8],
  gap: space[8],
  textGap: 1,
  barEnd: space[8],
  controls: { gap: space[6], minWidth: 46 },
  button: { size: 20, radius: 6, glyph: iconSize.xs, stop: 13 },
} as const;

export const macModelsFoot = { height: 28, padX: space[20] } as const;

export const macBlank = {
  glyph: 40,
  glyphOpacity: 0.3,
  glyphGap: 14,
  textGap: space[6],
  actionsTop: 20,
  actionsGap: space[12],
  // As far from the window's foot as the toolbar is from its top, so the words stand in the middle.
  bottom: 52,
  maxWidth: 440,
} as const;

export const macModelDetails = {
  width: 360,
  maxHeight: 400,
  padX: space[16],
  padTop: space[16],
  padBottom: 18,
  gap: space[8],
  headGap: space[8],
  headBottom: space[6],
  labelWidth: 104,
  labelGap: space[10],
  // From the name's own line, so the tip meets the row's edge and not the name.
  under: 13,
} as const;

export const macDownloadSheet = {
  width: 480,
  fieldTop: 14,
  labelTop: 18,
  labelBottom: space[6],
  // What is left of the sheet's 440 once its title, field and buttons are in.
  listMax: 250,
  groupRadius: 12,
  rowHeight: 44,
  rowPadX: space[12],
  rowGap: space[10],
  rowTextGap: 1,
  rowFactGap: space[4],
  hairlineStart: 38,
  check: iconSize.xs,
  tooLargeMark: 0.5,
  buttonsTop: 20,
  buttonsGap: space[8],
} as const;
