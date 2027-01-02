import { parseMarkdown } from "@/lib/markdown/parseMarkdown";
import {
  buildPayload,
  inlineToRuns,
  segmentBlocks,
} from "@/lib/markdown/selectableDoc";
import { componentLayout, nativeText } from "@/lib/design/tokens";
import tailwind from "@/../tailwind.config";

describe("segmentBlocks", () => {
  it("merges consecutive text blocks into one segment", () => {
    const segments = segmentBlocks(parseMarkdown("One.\n\nTwo.\n\n# Title\n\n- a\n- b"));
    expect(segments).toHaveLength(1);
    const [segment] = segments;
    expect(segment.kind).toBe("text");
    if (segment.kind !== "text") return;
    expect(segment.blocks.map((b) => b.style)).toEqual([
      "body",
      "body",
      "heading1",
      "bullet",
      "bullet",
    ]);
  });

  it("keeps an equation with a line break in the block of its paragraph on a phone", () => {
    const [segment] = segmentBlocks(parseMarkdown("So $x \\\\ y$ holds."));
    if (segment.kind !== "text") throw new Error("expected text");
    expect(segment.blocks).toHaveLength(1);
    expect(segment.blocks[0]).not.toHaveProperty("spacingAfter");
  });

  it("keeps code, tables and rules as their own blocks between segments", () => {
    const segments = segmentBlocks(
      parseMarkdown("Before.\n\n```js\nx\n```\n\nAfter."),
    );
    expect(segments.map((s) => s.kind)).toEqual(["text", "block", "text"]);
  });

  it("closes a list with the block gap and tightens the items", () => {
    const [segment] = segmentBlocks(parseMarkdown("- a\n- b\n- c"));
    if (segment.kind !== "text") throw new Error("expected text");
    expect(segment.blocks.map((b) => b.spacingAfter)).toEqual([nativeText.listGap, nativeText.listGap, undefined]);
  });

  it("numbers an ordered list from its start", () => {
    const [segment] = segmentBlocks(parseMarkdown("3. a\n4. b"));
    if (segment.kind !== "text") throw new Error("expected text");
    expect(segment.blocks.map((b) => b.marker)).toEqual(["3.", "4."]);
  });

  it("gives every item the wide marker column once the list reaches 10", () => {
    const tenItems = Array.from({ length: 10 }, (_, i) => `${i + 1}. x`).join("\n");
    const blocks = parseMarkdown(tenItems);
    const [segment] = segmentBlocks(blocks, false, undefined, true);
    if (segment.kind !== "text") throw new Error("expected text");
    expect(new Set(segment.blocks.map((b) => b.style))).toEqual(new Set(["orderedWide"]));
  });

  it("keeps the narrow column for a list that ends at 9", () => {
    const [segment] = segmentBlocks(parseMarkdown("7. a\n8. b\n9. c"));
    if (segment.kind !== "text") throw new Error("expected text");
    expect(segment.blocks.map((b) => b.style)).toEqual(["ordered", "ordered", "ordered"]);
  });

  it("widens every one-item list of a loose list that reaches 10", () => {
    const loose = Array.from({ length: 10 }, (_, i) => `${i + 1}. x`).join("\n\n");
    const blocks = parseMarkdown(loose);
    const [segment] = segmentBlocks(blocks, false, undefined, true);
    if (segment.kind !== "text") throw new Error("expected text");
    expect(new Set(segment.blocks.map((b) => b.style))).toEqual(new Set(["orderedWide"]));
  });

  it("draws quoted paragraphs in the quiet style", () => {
    const [segment] = segmentBlocks(parseMarkdown("Hi."), true);
    if (segment.kind !== "text") throw new Error("expected text");
    expect(segment.blocks[0]?.style).toBe("quote");
  });
});

describe("inlineToRuns", () => {
  it("carries emphasis, code and link targets", () => {
    const runs = inlineToRuns([
      { type: "text", value: "a " },
      { type: "bold", value: "b" },
      { type: "italic", value: "i" },
      { type: "code", value: "c" },
      { type: "link", value: "l", href: "https://x.test" },
    ]);
    expect(runs).toEqual([
      { text: "a " },
      { text: "b", isBold: true },
      { text: "i", isItalic: true },
      { text: "c", isCode: true },
      { text: "l", href: "https://x.test" },
    ]);
  });
});

describe("inlineToRuns with nested emphasis", () => {
  it("gives a run both faces, and a link or a formula the weight around it", () => {
    expect(
      inlineToRuns([
        { type: "bold", value: "b", isItalic: true },
        { type: "link", value: "l", href: "https://x.test", isBold: true },
        { type: "math", value: "x = 5", isBold: true },
      ]),
    ).toEqual([
      { text: "b", isBold: true, isItalic: true },
      { text: "l", href: "https://x.test", isBold: true },
      { text: "x", isBold: true, isItalic: true },
      { text: " = 5", isBold: true },
    ]);
  });
});

describe("buildPayload", () => {
  it("serialises blocks with the style table and colors", () => {
    const json = buildPayload({
      blocks: [{ style: "body", runs: [{ text: "hi" }] }],
      colors: { label: "#000000", secondary: "rgba(60,60,67,0.6)", link: "#0088FF" },
      actions: [{ id: "deepDive", title: "Deep Dive" }],
    });
    const parsed = JSON.parse(json) as {
      styles: { body: { lineHeight: number } };
      actions: unknown[];
    };
    expect(parsed.styles.body.lineHeight).toBe(24);
    expect(parsed.actions).toHaveLength(1);
  });

  const input = {
    blocks: [{ style: "bullet" as const, marker: "•", runs: [{ text: "hi" }], spacingAfter: 4 }],
    colors: { label: "#000000", secondary: "#000000", link: "#000000" },
    actions: [],
  };

  it("grows every measure with the reading size", () => {
    const parsed = JSON.parse(buildPayload({ ...input, scale: 1.5 })) as {
      blocks: { spacingAfter: number }[];
      styles: { bullet: { fontSize: number; lineHeight: number; markerWidth: number; spacingAfter: number; weight: string } };
      codeFontSize: number;
    };
    expect(parsed.styles.bullet).toMatchObject({ fontSize: 25.5, lineHeight: 36, markerWidth: 33, spacingAfter: 18, weight: "regular" });
    expect(parsed.blocks[0]?.spacingAfter).toBe(6);
    expect(parsed.codeFontSize).toBe(22.5);
  });

  it("names a menu for an empty selection only where there is one", () => {
    expect(buildPayload(input)).not.toContain("emptyActions");
    const withMenu = JSON.parse(buildPayload({ ...input, emptyActions: [{ id: "copy", title: "Copy" }] })) as { emptyActions: unknown };
    expect(withMenu.emptyActions).toEqual([{ id: "copy", title: "Copy" }]);
  });

  it("sets inline code in the face that the streamed code has", () => {
    const json = buildPayload({
      blocks: [{ style: "body", runs: [{ text: "x", isCode: true }] }],
      colors: { label: "#000000", secondary: "#000000", link: "#000000" },
      actions: [],
    });
    const { codeFontFamily } = JSON.parse(json) as { codeFontFamily?: string };
    expect(tailwind).toHaveProperty("theme.extend.fontFamily.mono.0", codeFontFamily);
  });
});

// A landed reply swaps the React tree for the text view, and must not move.
describe("the native styles", () => {
  it("add no tracking to the system font's own, which the streamed text has alone", () => {
    expect(Object.values(nativeText.styles).filter((style) => style.kern !== 0)).toEqual([]);
  });

  it("draw the bullet where the streamed dot was", () => {
    // Left edge and width of SF Pro's heavy bullet at 17pt, measured with CoreText.
    const glyph = { left: 1.72, width: 4.91 };
    const { bullet } = nativeText.styles;
    const { dotSize, dotGap } = componentLayout.markdownList;
    expect(bullet).toMatchObject({ fontSize: 17, markerWeight: "heavy" });
    expect(Math.abs((bullet.markerInset ?? 0) + glyph.left - (bullet.markerWidth - dotSize - dotGap))).toBeLessThan(0.25);
    expect(Math.abs(glyph.width - dotSize)).toBeLessThan(0.25);
  });
});
