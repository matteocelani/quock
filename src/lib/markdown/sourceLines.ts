// Reads one line of markdown source: the fence of a code block, the cells of a table row. The Mac takes more of what
// models write than the iPhone, whose replies stay as they were.

import { IS_MAC_BUILD } from "@/lib/device/macBuild";

const FENCE = "```";
// Under a list item the whole block is set in as far as the item's text, so there is no limit to how far.
const INDENTED_FENCE = /^(\s*)```/;
const LINE_BREAK_TAG = /[^\S\n]*<br\s*\/?>[^\S\n]*\n?/gi;
// A bar that belongs to the cell is written `\|`, in code too.
const CELL_BAR = /(?<!\\)\|/;

/** How far a fence is set in, or null when the line opens no code block. */
export function fenceIndent(line: string): number | null {
  if (!IS_MAC_BUILD) return line.startsWith(FENCE) ? 0 : null;
  return INDENTED_FENCE.exec(line)?.[1].length ?? null;
}

/** A line of a set-in code block as it stands in the block: a shorter indent than the fence's is all there is to cut. */
export function outdent(line: string, indent: number): string {
  const own = line.length - line.trimStart().length;
  return line.slice(Math.min(indent, own));
}

/** `<br>` is the only way to break a line inside a cell, and models use it in prose as well. */
export function breakLines(text: string): string {
  return IS_MAC_BUILD ? text.replace(LINE_BREAK_TAG, "\n") : text;
}

/** Splits a `|`-delimited row into trimmed cells, dropping the optional outer pipes. */
export function splitTableRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (!IS_MAC_BUILD) {
    if (s.endsWith("|")) s = s.slice(0, -1);
    return s.split("|").map((cell) => cell.trim());
  }
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  return s.split(CELL_BAR).map((cell) => breakLines(cell.replaceAll("\\|", "|")).trim());
}

// A GFM table delimiter row is all dashes/colons/pipes, e.g. `|---|:--:|`. Requiring it on the line after the header is what stops a lone `|` paragraph from misfiring as a table.
export function isTableDelimiter(line: string): boolean {
  return line.includes("-") && /^\s*\|?(\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?\s*$/.test(line);
}

// Thematic break: 3+ of the same -, * or _ (spaces allowed between), nothing else on the line.
export function isThematicBreak(line: string): boolean {
  return /^ {0,3}([-*_])( *\1){2,} *$/.test(line);
}
