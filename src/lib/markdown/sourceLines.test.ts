import { nativeText } from "@/lib/design/tokens";
import { parseMarkdown } from "@/lib/markdown/parseMarkdown";
import { blockToSelectable } from "@/lib/markdown/selectableDoc";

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

  it("holds a fence inside a longer one, and takes tildes for a fence", () => {
    expect(parseMarkdown("````markdown\n```js\ninner\n```\n````\nafter")).toEqual([
      { type: "code", lang: "markdown", value: "```js\ninner\n```" },
      { type: "paragraph", children: [{ type: "text", value: "after" }] },
    ]);
    expect(parseMarkdown("~~~js\nlet a = `x`;\n~~~")).toEqual([{ type: "code", lang: "js", value: "let a = `x`;" }]);
    expect(parseMarkdown("```one``` line\nnext")[0].type).toBe("paragraph");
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

  it("leaves a <br> that stands in code as it is written", () => {
    const text = (value: string): object => ({ type: "text", value });
    const code = (value: string): object => ({ type: "code", value });
    expect(parseMarkdown("Use the `<br>` tag, `a<br/>b`<br>here")).toEqual([
      { type: "paragraph", children: [text("Use the "), code("<br>"), text(" tag, "), code("a<br/>b"), text("\nhere")] },
    ]);
    expect(parseMarkdown("| tag | what |\n|---|---|\n| `<br>` | break |")[0]).toMatchObject({
      rows: [[[code("<br>")], [text("break")]]],
    });
  });

  it("holds the line while a code span with a <br> is still being written", () => {
    expect(parseMarkdown("Use the `<br>")).toEqual([{ type: "paragraph", children: [{ type: "text", value: "Use the `<br>" }] }]);
  });

  it("breaks a list item at <br>, and sets its next line in as far as the first", () => {
    const [list] = parseMarkdown("- one<br>two\n- three `<br>`<br>");
    expect(list).toEqual({
      type: "list",
      items: [[{ type: "text", value: "one\ntwo" }], [{ type: "text", value: "three " }, { type: "code", value: "<br>" }]],
    });
    expect(blockToSelectable(list)?.map(({ marker, spacingAfter }) => [marker, spacingAfter])).toEqual([
      ["•", 0],
      ["", nativeText.listGap],
      ["•", undefined],
    ]);
  });

  it("closes a code block only at a bare fence set in no further than its own", () => {
    const readme = "# Tool\n\n1. Run\n   ```bash\n   npm i\n   ```\n2. Open";
    expect(parseMarkdown("```markdown\n" + readme + "\n```\nDone")).toEqual([
      { type: "code", lang: "markdown", value: readme },
      { type: "paragraph", children: [{ type: "text", value: "Done" }] },
    ]);
    const docstring = 'def f():\n    """\n    ```\n    f()\n    ```\n    """';
    expect(parseMarkdown("```python\n" + docstring + "\n```")).toEqual([{ type: "code", lang: "python", value: docstring }]);
  });

  it("reads Windows line ends as plain ones", () => {
    expect(parseMarkdown("one\\\r\ntwo\r\n\r\n```js\r\nx\r\n```\r\n---\r\n")).toEqual([
      { type: "paragraph", children: [{ type: "text", value: "one\ntwo" }] },
      { type: "code", lang: "js", value: "x" },
      { type: "rule" },
    ]);
  });

  // With the fault the parser never returns, so this one stops the run rather than failing.
  it.each(["# Title\r\nText", "# Title\r", "# Ti\u2028tle"])("gets past the heading of %j", (source) => {
    expect(parseMarkdown(source)[0]).toMatchObject({ type: "heading", level: 1 });
  });
});
