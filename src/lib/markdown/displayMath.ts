// Both LaTeX display forms; models pick either, sometimes both in one reply.
const DISPLAY_DELIMITERS = [
  { open: "$$", close: "$$" },
  { open: "\\[", close: "\\]" },
] as const;
export type DisplayDelimiter = (typeof DISPLAY_DELIMITERS)[number];
// `\\` is matched to be skipped: the row spacing in `\\[4pt]` opens nothing.
export const DISPLAY_TOKENS = /\\\\|\$\$|\\[[\]]/g;
// A delimiter opening a block the line never closes. A self-contained `$$…$$` is deliberately NOT one: it stays with
// its paragraph, where the splitter can cut the prose around it instead of the scan swallowing the lines below.
export function openDisplayDelimiter(
  line: string,
): DisplayDelimiter | null {
  const trimmed = line.trim();
  for (const delimiter of DISPLAY_DELIMITERS) {
    if (!trimmed.startsWith(delimiter.open)) continue;
    const rest = trimmed.slice(delimiter.open.length);
    return rest.includes(delimiter.close) ? null : delimiter;
  }
  return null;
}
// A display block claimed line-by-line rather than inside the paragraph, so a `-` or `|` in the equation is never read
// as a bullet or a table row. A blank line ends it: an unterminated `$$` then costs one paragraph, not the whole reply.
export function readDisplayMath(
  lines: string[],
  start: number,
): { value: string; next: number } | null {
  const delimiter = openDisplayDelimiter(lines[start]);
  if (delimiter === null) return null;
  const head = lines[start].trim().slice(delimiter.open.length);
  const body: string[] = head.trim().length > 0 ? [head] : [];
  let i = start + 1;
  while (i < lines.length && lines[i].trim() !== "") {
    const current = lines[i].trim();
    if (current.endsWith(delimiter.close)) {
      const tail = current.slice(0, -delimiter.close.length);
      if (tail.trim().length > 0) body.push(tail);
      return { value: body.join("\n"), next: i + 1 };
    }
    body.push(lines[i]);
    i += 1;
  }
  // Unterminated: emit what arrived, so a streaming equation forms in place the way a fenced code block does. `next`
  // always moves past the opener, or an orphan `$$` would leave the block scanner circling the same line.
  return { value: body.join("\n"), next: i };
}

interface ParagraphPart {
  value: string;
  isMath: boolean;
}
// Display math written inline with the prose (`System: $$x = 1$$`) still owns its own line, so the paragraph is cut
// around it instead of the equation being dragged into the text flow.
export function splitDisplayMath(text: string): ParagraphPart[] {
  const parts: ParagraphPart[] = [];
  let cursor = 0;
  while (cursor < text.length) {
    let found: { start: number; end: number; value: string } | null = null;
    for (const delimiter of DISPLAY_DELIMITERS) {
      const start = text.indexOf(delimiter.open, cursor);
      if (start === -1) continue;
      const from = start + delimiter.open.length;
      const close = text.indexOf(delimiter.close, from);
      if (close === -1) continue;
      const value = text.slice(from, close);
      if (value.trim().length === 0) continue;
      if (found === null || start < found.start) {
        found = { start, end: close + delimiter.close.length, value };
      }
    }
    if (found === null) break;
    if (found.start > cursor) {
      parts.push({ value: text.slice(cursor, found.start), isMath: false });
    }
    parts.push({ value: found.value, isMath: true });
    cursor = found.end;
  }
  if (cursor < text.length) {
    parts.push({ value: text.slice(cursor), isMath: false });
  }
  return parts;
}
// What an equation opened on line `from` and closed on line `to` would hold, line breaks kept.
export function textBetween(
  lines: string[],
  from: number,
  to: number,
  { open, close }: DisplayDelimiter,
): string {
  const head = lines[from].slice(lines[from].lastIndexOf(open) + open.length);
  const tail = lines[to].slice(0, lines[to].indexOf(close));
  return [head, ...lines.slice(from + 1, to), tail].join("\n");
}
// A `$$` with only an item below it is a price tier ("Dinner $$", "Mid-range ($$):"), not an equation. Greek counts as
// math; other scripts do not, since their words would pass for variables in `isInlineMath`.
const ITEM_UNDER_TIER = /^[^A-Za-z\u0370-\u03ff\d\\\n]*\n\s*(?:[-*]|\d+\.) /;
// A backtick in between means the delimiter was quoted as code, so it opened nothing either.
export function opensNothing(between: string, { open }: DisplayDelimiter): boolean {
  return between.includes("`") || (open === "$$" && ITEM_UNDER_TIER.test(between));
}
// An equation hugs its `$$` or has a left side before its `=`; a tier's legend ("$$ = moderate") has neither.
// Three letters after a hugging minus are a word ("$$-rated"), not a negative term.
const EQUATION_START =
  /^(?:-(?![A-Za-z]{3}))?[A-Za-z\u0370-\u03ff\d\\]|^\s*-?[A-Za-z\u0370-\u03ff\d\\({[|][^=$\n]*=/;
// `\[` needs no such proof: unlike `$$`, it is never a price.
export function startsEquation(between: string, { open }: DisplayDelimiter): boolean {
  return open !== "$$" || EQUATION_START.test(between);
}
// The delimiter still open after a line, given the one open before it.
export function openAfterLine(
  line: string,
  before: DisplayDelimiter | null,
): DisplayDelimiter | null {
  let open = before;
  for (const token of line.match(DISPLAY_TOKENS) ?? []) {
    if (open === null) open = DISPLAY_DELIMITERS.find((d) => d.open === token) ?? null;
    else if (token === open.close) open = null;
  }
  return open;
}
