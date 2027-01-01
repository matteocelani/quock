// Where a bold or italic span ends, and how its style reaches what it holds. Emphasis nests one level each way; a
// marker that does not hug its words, or never closes, stays literal text.

import type { InlineNode } from "@/lib/markdown/parseMarkdown";

interface EmphasisSpan {
  style: "isBold" | "isItalic";
  inner: string;
  end: number;
}

function isGap(char: string | undefined): boolean {
  return char === " " || char === "\n";
}

function isWord(char: string | undefined): boolean {
  return char !== undefined && !isGap(char);
}

// Past the code span that opens here, or null when none does: the asterisks in one are its own.
function afterCode(input: string, at: number): number | null {
  const close = input[at] === "`" ? input.indexOf("`", at + 1) : -1;
  return close === -1 ? null : close + 1;
}

// An italic opened in here and still open: the first `*` of a closing `***` is then its end, not the bold's.
function hasOpenItalic(inner: string): boolean {
  let isOpen = false;
  for (let i = 0; i < inner.length; i += 1) {
    const next = afterCode(inner, i);
    if (next !== null) i = next - 1;
    else if (inner[i] === "*") {
      isOpen = isOpen ? isGap(inner[i - 1]) : isWord(inner[i + 1]);
    }
  }
  return isOpen;
}

// The last place a marker could close, so an opener past it is known to be open without reading on: a long line of
// them would otherwise be read once per marker, on every chunk of the reply.
function lastEndOf(input: string, marker: string): number {
  let i = input.lastIndexOf(marker);
  while (i > 0 && isGap(input[i - 1])) i = input.lastIndexOf(marker, i - 1);
  return i > 0 ? i : -1;
}

// Reads the span that opens at an asterisk of `input`, or null when none does.
export function emphasisReader(input: string): (at: number) => EmphasisSpan | null {
  const lastBoldEnd = lastEndOf(input, "**");
  const lastItalicEnd = lastEndOf(input, "*");

  const findBoldEnd = (from: number, hasCode: boolean): number => {
    for (let i = from; i <= lastBoldEnd; i += 1) {
      const next = hasCode ? afterCode(input, i) : null;
      if (next !== null) i = next - 1;
      else if (input.startsWith("**", i) && !isGap(input[i - 1])) {
        return input[i + 2] === "*" && hasOpenItalic(input.slice(from, i)) ? i + 1 : i;
      }
    }
    return -1;
  };
  const findItalicEnd = (from: number, hasCode: boolean): number => {
    for (let i = from; i <= lastItalicEnd; i += 1) {
      const next = hasCode ? afterCode(input, i) : null;
      if (next !== null) i = next - 1;
      else if (input.startsWith("**", i)) {
        const isOpener = isWord(input[i + 2]);
        const isAfterWord = i > from && !isGap(input[i - 1]);
        const end = isOpener ? boldEnd(i + 2) : -1;
        if (end !== -1) i = end + 1;
        else if (isAfterWord) return i;
        // A bold still being written: ending the italic on one of its markers would be taken back when it closes.
        else if (isOpener) return -1;
        else i += 1;
      } else if (input[i] === "*" && !isGap(input[i - 1])) return i;
    }
    return -1;
  };
  // An orphan backtick can pair with one past the span and hide its end, so the search then runs again without code.
  const boldEnd = (from: number): number => {
    const end = findBoldEnd(from, true);
    return end === -1 ? findBoldEnd(from, false) : end;
  };
  const italicEnd = (from: number): number => {
    const end = findItalicEnd(from, true);
    return end === -1 ? findItalicEnd(from, false) : end;
  };

  return (at) => {
    const isDouble = input[at + 1] === "*";
    const from = at + (isDouble ? 2 : 1);
    if (!isWord(input[from])) return null;
    const close = isDouble ? boldEnd(from) : italicEnd(from);
    if (close === -1) return null;
    const inner = input.slice(from, close);
    // `***bold** then italic*`: the bold is the inner one.
    if (isDouble && inner.startsWith("*") && hasOpenItalic(inner)) {
      const outer = italicEnd(at + 1);
      if (outer !== -1) return { style: "isItalic", inner: input.slice(at + 1, outer), end: outer + 1 };
    }
    return { style: isDouble ? "isBold" : "isItalic", inner, end: close + (isDouble ? 2 : 1) };
  };
}

// Flat, not a tree: each piece carries its own style, as the runs of the native text view do. Code keeps its one face.
export function emphasise(nodes: readonly InlineNode[], style: EmphasisSpan["style"]): InlineNode[] {
  const isBold = style === "isBold";
  return nodes.map((node): InlineNode => {
    switch (node.type) {
      case "text":
        return { type: isBold ? "bold" : "italic", value: node.value };
      case "bold":
        return isBold ? node : { ...node, isItalic: true };
      case "italic":
        return isBold ? { type: "bold", value: node.value, isItalic: true } : node;
      case "link":
        return { ...node, [style]: true };
      case "math":
        return isBold ? { ...node, isBold } : node;
      case "code":
        return node;
    }
  });
}
