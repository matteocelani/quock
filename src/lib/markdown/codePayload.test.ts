import { buildCodePayload, codeSize } from "@/lib/markdown/codePayload";

describe("codeSize", () => {
  it("is as wide as the longest line, tabs and wide glyphs counted for what they take", () => {
    const plain = codeSize("ab\nabcdefgh", 1);
    expect(plain.height).toBe(36);
    expect(codeSize("\t\tabcdefgh", 1).width).toBeGreaterThan(plain.width);
    expect(codeSize("日本語日本語日本", 1).width).toBeGreaterThan(plain.width);
  });

  it("grows with the reading size", () => {
    expect(codeSize("abc", 1.5).height).toBe(27);
  });
});

describe("buildCodePayload", () => {
  it("is one block of coloured runs in the code face", () => {
    const payload = JSON.parse(
      buildCodePayload({
        runs: [{ text: "x\ny", color: "#FF0000" }],
        colors: { label: "#000000", secondary: "#000000", link: "#000000" },
        actions: [],
        emptyActions: [{ id: "copyCode", title: "Copy Code" }],
        scale: 1.5,
      }),
    ) as { blocks: { style: string; runs: unknown[] }[]; styles: Record<string, { lineHeight: number }>; codeFontFamily: string };
    expect(payload.blocks).toEqual([{ style: "code", runs: [{ text: "x\ny", color: "#FF0000", isCode: true }] }]);
    expect(payload.styles.code?.lineHeight).toBe(27);
    expect(payload.codeFontFamily).toBe("Menlo");
  });
});
