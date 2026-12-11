// Turns parsed markdown into the document the native selectable text view draws: consecutive text blocks become one
// segment (so a selection can span paragraphs), everything else stays a React block between segments.

import { mathToSegments } from "@/lib/markdown/mathText";
import type { BlockNode, InlineNode } from "@/lib/markdown/parseMarkdown";
import { nativeText, type NativeTextStyleKey } from "@/lib/design/tokens";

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

// The first number with two digits, which no longer fits the narrow marker column.
const WIDE_MARKER_FROM = 10;

// Every ordered list in a reply takes the wide marker column once any of them reaches "10.": a loose list parses as one
// list per item, so "9." and "10." are separate lists that still have to line up.
export function hasWideOrderedList(blocks: readonly BlockNode[]): boolean {
  return blocks.some((b) => b.type === "orderedList" && b.start + b.items.length - 1 >= WIDE_MARKER_FROM);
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
        runs.push({ text: node.value, isBold: true });
        break;
      case "italic":
        runs.push({ text: node.value, isItalic: true });
        break;
      case "code":
        runs.push({ text: node.value, isCode: true });
        break;
      case "link":
        runs.push({ text: node.value, href: node.href });
        break;
      case "math":
        for (const segment of mathToSegments(node.value)) {
          runs.push(
            segment.isVariable
              ? { text: segment.text, isItalic: true }
              : { text: segment.text },
          );
        }
        break;
    }
  }
  return runs;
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
      return [
        { style: isQuoted ? "quote" : "body", runs: inlineToRuns(node.children) },
      ];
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
      return node.items.map((item, index) => ({
        style: isOrdered ? orderedStyle : "bullet",
        marker: isOrdered ? `${node.start + index}.` : "•",
        runs: inlineToRuns(item),
        // Items sit closer to each other than the list does to what follows.
        ...(index < node.items.length - 1 ? { spacingAfter: nativeText.listGap } : {}),
      }));
    }
    default:
      return null;
  }
}

// `isolated` keeps one block in a text segment of its own, so it can be drawn apart (a search hit's wash).
export function segmentBlocks(blocks: BlockNode[], isQuoted = false, isolated?: number): Segment[] {
  const segments: Segment[] = [];
  const isWideOrdered = hasWideOrderedList(blocks);
  blocks.forEach((node, index) => {
    const drawn = blockToSelectable(node, isQuoted, isWideOrdered);
    if (drawn === null) {
      segments.push({ kind: "block", index, node });
      return;
    }
    const last = segments[segments.length - 1];
    const canJoin = index !== isolated && (last?.kind !== "text" || last.start !== isolated);
    if (last !== undefined && last.kind === "text" && canJoin) {
      last.blocks.push(...drawn);
      return;
    }
    segments.push({ kind: "text", start: index, blocks: [...drawn] });
  });
  return segments;
}

export interface SelectablePayloadInput {
  blocks: SelectableBlock[];
  colors: { label: string; secondary: string; link: string };
  actions: { id: string; title: string; isDisabled?: boolean }[];
}

// One JSON string crosses the bridge, so the native side decodes a single prop instead of a tree of records.
export function buildPayload(input: SelectablePayloadInput): string {
  return JSON.stringify({
    blocks: input.blocks.map((block) => ({
      ...block,
      runs: block.runs.map((run) => ({ ...run })),
    })),
    styles: nativeText.styles,
    colors: input.colors,
    actions: input.actions,
    codeFontSize: nativeText.codeFontSize,
  });
}
