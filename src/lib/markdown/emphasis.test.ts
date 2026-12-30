import { parseInline, type InlineNode } from "@/lib/markdown/parseMarkdown";
import { inlineToPlainText } from "@/lib/markdown/toPlainText";

const text = (value: string): InlineNode => ({ type: "text", value });
const bold = (value: string): InlineNode => ({ type: "bold", value });
const italic = (value: string): InlineNode => ({ type: "italic", value });
const both = (value: string): InlineNode => ({ type: "bold", value, isItalic: true });

describe("nested emphasis", () => {
  it.each<[string, InlineNode[]]>([
    ["**La barca si chiama *Silver Heron*.**", [bold("La barca si chiama "), both("Silver Heron"), bold(".")]],
    ["**Title: *Dune***", [bold("Title: "), both("Dune")]],
    ["***Dune* is long**", [both("Dune"), bold(" is long")]],
    ["*see **this** now*", [italic("see "), both("this"), italic(" now")]],
    ["*see **this***", [italic("see "), both("this")]],
    ["***Note:** read it*", [both("Note:"), italic(" read it")]],
    ["a ***both*** b", [text("a "), both("both"), text(" b")]],
    ["**Run `npm i` now**", [bold("Run "), { type: "code", value: "npm i" }, bold(" now")]],
    ["**Use `*args` and `**kwargs`**", [bold("Use "), { type: "code", value: "*args" }, bold(" and "), { type: "code", value: "**kwargs" }]],
    ["**See [docs](https://x.test)**", [bold("See "), { type: "link", value: "docs", href: "https://x.test", isBold: true }]],
    ["*[docs](https://x.test)*", [{ type: "link", value: "docs", href: "https://x.test", isItalic: true }]],
    ["**So $x = 5$**", [bold("So "), { type: "math", value: "x = 5", isBold: true }]],
  ])("reads %s", (source, nodes) => {
    expect(parseInline(source)).toEqual(nodes);
  });

  it.each<[string, InlineNode[]]>([
    ["2 * 3 * 4", [text("2 * 3 * 4")]],
    ["2 ** 3 ** 4", [text("2 ** 3 ** 4")]],
    ["**never closed", [text("**never closed")]],
    ["**never closed, *but this is*", [text("**never closed, "), italic("but this is")]],
    ["**a *b**", [bold("a *b")]],
    ["**a * b * c**", [bold("a * b * c")]],
    ["**bold***", [bold("bold"), text("*")]],
    ["*foo**", [italic("foo"), text("*")]],
    ["**a ` b** c ` d", [bold("a ` b"), text(" c ` d")]],
    ["**a ` ` b**", [bold("a ` ` b")]],
    ["**$5-$10** or \\$3", [bold("$5-$10"), text(" or $3")]],
    ["**one** and **two**", [bold("one"), text(" and "), bold("two")]],
    ["*one* and **two**", [italic("one"), text(" and "), bold("two")]],
  ])("keeps %s as it reads", (source, nodes) => {
    expect(parseInline(source)).toEqual(nodes);
  });

  // While it is written, a marker is either still there or gone for good: no word turns one way and then back.
  it.each([
    "say **The boat is *Silver Heron*.** ok",
    "say *see **this** now* ok",
    "say **bold** and *italic* ok",
    "say *see **this*** ok",
  ])("never styles a word one way and then takes it back: %s", (source) => {
    const styleOf = (nodes: InlineNode[], word: string): string | undefined => {
      const node = nodes.find((n) => n.value.includes(word));
      return node && node.type !== "text" ? JSON.stringify({ ...node, value: "" }) : undefined;
    };
    for (const word of ["boat", "Silver", "see", "this", "bold", "italic"]) {
      const styles = Array.from({ length: source.length }, (_, end) => styleOf(parseInline(source.slice(0, end + 1)), word));
      const seen = styles.filter((style, index) => style !== undefined && style !== styles[index - 1]);
      const first = styles.findIndex((style) => style !== undefined);
      expect(styles.slice(first).includes(undefined) && first >= 0).toBe(false);
      expect(seen.length).toBeLessThanOrEqual(2);
    }
  });

  it("copies and shares the words alone", () => {
    expect(inlineToPlainText(parseInline("**The *Silver Heron* runs `go` on [x](https://x.test)** ***now***"))).toBe(
      "The Silver Heron runs go on x now",
    );
  });

  it("stays fast on a long line of markers that never close", () => {
    for (const run of ["*a ", "**a ", "*a **b ", "**a *b ", "***a* ", "`*a **"]) {
      const started = performance.now();
      parseInline(run.repeat(1500));
      expect(performance.now() - started).toBeLessThan(500);
    }
  });
});
