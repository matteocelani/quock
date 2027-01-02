// A fenced block for the native text view: one block of code runs in their own ink, and the width its longest line needs,
// so it never wraps and the block scrolls sideways instead.

import { nativeText } from "@/lib/design/tokens/type";
import { macThread } from "@/lib/design/tokens/components/macThread";
import { grow } from "@/lib/device/readingScale";
import type { SelectableAction } from "@/lib/markdown/selectableDoc";

// Menlo's advance, as a share of its size.
const GLYPH_ADVANCE = 0.603;
const TAB_COLUMNS = 4;
// From here on (CJK, emoji) a glyph is drawn by another face, up to two columns wide.
const WIDE_FROM = 0x1100;

export interface CodeRun {
  text: string;
  color: string;
}

export interface CodePayloadInput {
  runs: readonly CodeRun[];
  colors: { label: string; secondary: string; link: string };
  actions: readonly SelectableAction[];
  emptyActions: readonly SelectableAction[];
  scale: number;
}

function columnsOf(line: string): number {
  let columns = 0;
  for (const char of line) {
    if (char === "\t") columns += TAB_COLUMNS;
    else columns += (char.codePointAt(0) ?? 0) >= WIDE_FROM ? 2 : 1;
  }
  return columns;
}

export function codeSize(code: string, scale: number): { width: number; height: number } {
  const lines = code.split("\n");
  const columns = Math.max(...lines.map(columnsOf));
  return {
    width: Math.ceil(columns * grow(nativeText.codeFontSize, scale) * GLYPH_ADVANCE) + macThread.code.selectionReach,
    height: lines.length * grow(macThread.code.lineHeight, scale),
  };
}

export function buildCodePayload({ runs, colors, actions, emptyActions, scale }: CodePayloadInput): string {
  const fontSize = grow(nativeText.codeFontSize, scale);
  return JSON.stringify({
    blocks: [{ style: "code", runs: runs.map((run) => ({ ...run, isCode: true })) }],
    styles: {
      code: { fontSize, lineHeight: grow(macThread.code.lineHeight, scale), weight: "regular", kern: 0, spacingAfter: 0, color: "label" },
    },
    colors,
    actions,
    emptyActions,
    codeFontSize: fontSize,
    codeFontFamily: nativeText.codeFontFamily,
  });
}
