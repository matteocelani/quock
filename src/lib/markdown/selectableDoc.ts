// Turns parsed markdown into the document the native selectable text view draws: consecutive text blocks become one
// segment (so a selection can span paragraphs), everything else stays a React block between segments.

import { mathToSegments } from "@/lib/markdown/mathText";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import type { BlockNode, InlineNode } from "@/lib/markdown/parseMarkdown";
import { nativeText, type NativeTextStyle, type NativeTextStyleKey } from "@/lib/design/tokens/type";
import { grow } from "@/lib/device/readingScale";

export interface SelectableRun {
  text: string;
  isBold?: boolean;
  isItalic?: boolean;
  isCode?: boolean;
  href?: string;
}

export interface SelectableBlock {
  style: NativeTextStyleKey;
  marker?: string;
  runs: SelectableRun[];
  isCentered?: boolean;
  spacingAfter?: number;
}

export type Segment =
  | { kind: "text"; start: number; blocks: SelectableBlock[] }
  | { kind: "block"; index: number; node: BlockNode };

export function inlineToRuns(nodes: InlineNode[]): SelectableRun[] {
  const runs: SelectableRun[] = [];
  for (const node of nodes) {
    switch (node.type) {
      case "text":
        runs.push({ text: node.value });
        break;
      case "bold":
        runs.push({ text: node.value, isBold: true, ...(node.isItalic && { isItalic: true }) });
        break;
      case "italic":
        runs.push({ text: node.value, isItalic: true });
        break;
      case "code":
        runs.push({ text: node.value, isCode: true });
        break;
      case "link":
        runs.push({
          text: node.value,
          href: node.href,
          ...(node.isBold && { isBold: true }),
          ...(node.isItalic && { isItalic: true }),
        });
        break;
      case "math":
        for (const segment of mathToSegments(node.value)) {
          runs.push({
            text: segment.text,
            ...(node.isBold && { isBold: true }),
            ...(segment.isVariable && { isItalic: true }),
          });
        }
        break;
    }
  }
  return runs;
}

// A kept line break starts a block of its own, with no gap above it: inside a block the text view would add one.
function splitLines(runs: SelectableRun[]): SelectableRun[][] {
  if (!IS_MAC_BUILD) return [runs];
  const lines: SelectableRun[][] = [[]];
  for (const run of runs) {
    run.text.split("\n").forEach((text, index) => {
      if (index > 0) lines.push([]);
      if (text !== "") lines[lines.length - 1].push({ ...run, text });
    });
  }
  return lines;
}

const HEADING_STYLES = [
  "heading1",
  "heading2",
  "heading3",
  "heading4",
  "heading5",
  "heading6",
] as const;

// Null for a block the text view cannot draw (code, tables and rules keep their own React views).
export function blockToSelectable(
  node: BlockNode,
  isQuoted = false,
  isWideOrdered = false,
): SelectableBlock[] | null {
  switch (node.type) {
    case "paragraph":
      return splitLines(inlineToRuns(node.children)).map((runs, index, lines) => ({
        style: isQuoted ? "quote" : "body",
        runs,
        ...(index < lines.length - 1 ? { spacingAfter: 0 } : {}),
      }));
    case "heading":
      return [
        { style: HEADING_STYLES[node.level - 1], runs: inlineToRuns(node.children) },
      ];
    case "math":
      return [{ style: "math", runs: inlineToRuns([node]), isCentered: true }];
    case "list":
    case "orderedList": {
      const isOrdered = node.type === "orderedList";
      const orderedStyle = isWideOrdered ? "orderedWide" : "ordered";
      return node.items.flatMap((item, index) =>
        splitLines(inlineToRuns(item)).map((runs, line, lines) => ({
          style: isOrdered ? orderedStyle : "bullet",
          // An empty marker sets a further line of the item in as far as its first.
          marker: line > 0 ? "" : isOrdered ? `${node.start + index}.` : "•",
          runs,
          // Items sit closer to each other than the list does to what follows.
          ...(line < lines.length - 1 ? { spacingAfter: 0 } : index < node.items.length - 1 ? { spacingAfter: nativeText.listGap } : {}),
        })),
      );
    }
    default:
      return null;
  }
}

// `isolated` keeps one block in a text segment of its own, so it can be drawn apart (a search hit's wash).
export function segmentBlocks(
  blocks: BlockNode[],
  isQuoted = false,
  isolated?: number,
  isWideOrdered = false,
): Segment[] {
  const segments: Segment[] = [];
  blocks.forEach((node, index) => {
    const drawn = blockToSelectable(node, isQuoted, isWideOrdered);
    if (drawn === null) {
      segments.push({ kind: "block", index, node });
      return;
    }
    const last = segments[segments.length - 1];
    const canJoin = index !== isolated && (last?.kind !== "text" || last.start !== isolated);
    if (last !== undefined && last.kind === "text" && canJoin) {
      segments[segments.length - 1] = {
        ...last,
        blocks: [...last.blocks, ...drawn],
      };
      return;
    }
    segments.push({ kind: "text", start: index, blocks: [...drawn] });
  });
  return segments;
}

export interface SelectablePayloadInput {
  blocks: SelectableBlock[];
  colors: { label: string; secondary: string; link: string };
  actions: SelectableAction[];
  // The menu of a right click with nothing selected; only the Mac has one.
  emptyActions?: readonly SelectableAction[];
  // How much larger than drawn the text is set (`useReadingScale`).
  scale?: number;
}

export interface SelectableAction {
  id: string;
  title: string;
  isDisabled?: boolean;
}

// Every measure of a style grows with its words, so an enlarged reply keeps its proportions.
export function grownStyle(style: NativeTextStyle, scale: number): NativeTextStyle {
  const grown = Object.fromEntries(
    Object.entries(style).map(([key, value]) => [key, typeof value === "number" ? grow(value, scale) : value]),
  );
  return { ...style, ...grown };
}

function grownStyles(scale: number): Record<string, NativeTextStyle> {
  if (scale === 1) return nativeText.styles;
  return Object.fromEntries(Object.entries(nativeText.styles).map(([key, style]) => [key, grownStyle(style, scale)]));
}

// One JSON string crosses the bridge, so the native side decodes a single prop instead of a tree of records.
export function buildPayload(input: SelectablePayloadInput): string {
  const { scale = 1 } = input;
  return JSON.stringify({
    blocks: input.blocks.map((block) => ({
      ...block,
      ...(block.spacingAfter !== undefined ? { spacingAfter: grow(block.spacingAfter, scale) } : {}),
      runs: block.runs.map((run) => ({ ...run })),
    })),
    styles: grownStyles(scale),
    colors: input.colors,
    actions: input.actions,
    emptyActions: input.emptyActions,
    codeFontSize: grow(nativeText.codeFontSize, scale),
    codeFontFamily: nativeText.codeFontFamily,
  });
}
