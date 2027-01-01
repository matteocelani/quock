import { parseMarkdown } from "@/lib/markdown/parseMarkdown";

jest.mock("@/lib/device/macBuild", () => ({ IS_MAC_BUILD: true }));

describe("what models write, on the Mac", () => {
  it("draws a code block that stands inside a list, and the list goes on after it", () => {
    const source = "1. Install it:\n   ```bash\n   if x; then\n     run\n   fi\n   ```\n2. Open it";
    expect(parseMarkdown(source)).toEqual([
      { type: "orderedList", start: 1, items: [[{ type: "text", value: "Install it:" }]] },
      { type: "code", lang: "bash", value: "if x; then\n  run\nfi" },
      { type: "orderedList", start: 2, items: [[{ type: "text", value: "Open it" }]] },
    ]);
  });

  it("takes no more from a line than its own indent", () => {
    expect(parseMarkdown("  ```\n\nleft\n    right\n  ```")).toEqual([{ type: "code", value: "\nleft\n  right" }]);
  });

  it("breaks a line at <br>, in a cell and in prose", () => {
    const [table] = parseMarkdown("| a | b |\n|---|---|\n| one<br>two | three <br/> four |");
    expect(table).toMatchObject({
      rows: [[[{ type: "text", value: "one\ntwo" }], [{ type: "text", value: "three\nfour" }]]],
    });
    expect(parseMarkdown("one<br>\ntwo")).toEqual([{ type: "paragraph", children: [{ type: "text", value: "one\ntwo" }] }]);
  });

  it("keeps an escaped bar in its cell", () => {
    const [table] = parseMarkdown("| a | b |\n|---|---|\n| `x \\| y` | z |");
    expect(table).toMatchObject({ rows: [[[{ type: "code", value: "x | y" }], [{ type: "text", value: "z" }]]] });
  });
});
