// Reads one line of markdown source: the fence of a code block, the cells of a table row. The Mac takes more of what
// models write than the iPhone, whose replies stay as they were.

import { IS_MAC_BUILD } from "@/lib/device/macBuild";

const FENCE = "```";
// Under a list item the whole block is set in as far as the item's text, so there is no limit to how far.
// A fence is as long as it needs to be to hold another; backticks after it make the line prose.
const INDENTED_FENCE = /^(\s*)(`{3,}(?=[^`]*$)|~{3,})/;
const BARE_FENCE = /^(\s*)(`{3,}|~{3,})\s*$/;
// Code comes first, so a tag inside it is passed over; a span still being written runs to the end of the text.
const CODE_OR_BREAK_TAG = /`[^`]*(?:`|$)|[^\S\n]*<br\s*\/?>[^\S\n]*\n?/gi;
// A bar that belongs to the cell is written `\|`, in code too.
const CELL_BAR = /(?<!\\)\|/;

/** The lines of a source, with Windows line ends read as plain ones. */
export function linesOf(source: string): string[] {
  return source.split(IS_MAC_BUILD ? /\r?\n/ : "\n");
}

export interface Fence {
  // How far it is set in.
  indent: number;
  mark: string;
}

/** The fence a line opens a code block with, or null when it opens none. */
export function openFence(line: string): Fence | null {
  if (!IS_MAC_BUILD) return line.startsWith(FENCE) ? { indent: 0, mark: FENCE } : null;
  const found = INDENTED_FENCE.exec(line);
  return found === null ? null : { indent: found[1].length, mark: found[2] };
}

/** A fence set in further than the block's own, a shorter one, or one that names a language, is part of the code. */
export function closesFence(line: string, { indent, mark }: Fence): boolean {
  if (!IS_MAC_BUILD) return line.startsWith(FENCE);
  const found = BARE_FENCE.exec(line);
  return found !== null && found[1].length <= indent && found[2].startsWith(mark);
}

/** A line of a set-in code block as it stands in the block: a shorter indent than the fence's is all there is to cut. */
export function outdent(line: string, indent: number): string {
  const own = line.length - line.trimStart().length;
  return line.slice(Math.min(indent, own));
}

/** `<br>` is the only way to break a line inside a cell, and models use it in prose as well. */
export function breakLines(text: string): string {
  if (!IS_MAC_BUILD) return text;
  return text.replace(CODE_OR_BREAK_TAG, (found) => (found.startsWith("`") ? found : "\n")).replace(/^\n+|\n+$/g, "");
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
