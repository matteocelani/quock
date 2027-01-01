import { parseMarkdown } from "@/lib/markdown/parseMarkdown";
import { markSearchTerm } from "@/modules/chat/lib/markSearchTerm";

describe("markSearchTerm", () => {
  it("bolds every occurrence, keeping the original casing", () => {
    expect(markSearchTerm("Anchor a Regex. This regex works", "regex")).toBe(
      "Anchor a **Regex**. This **regex** works",
    );
  });
  it("leaves fenced and inline code alone", () => {
    expect(markSearchTerm("use `regex` and\n```\nregex\n```\nregex", "regex")).toBe(
      "use `regex` and\n```\nregex\n```\n**regex**",
    );
  });
  it("leaves a fence of any length or of tildes alone, and marks what follows it", () => {
    for (const code of ["~~~js\nregex\n~~~", "````md\n```js\nregex\n```\nregex\n````", "- a\n  ```\n  regex\n  ```", "```regex``` or"]) {
      expect(markSearchTerm(`${code}\nregex`, "regex")).toBe(`${code}\n**regex**`);
    }
    expect(markSearchTerm("regex\n~~~\nregex", "regex")).toBe("**regex**\n~~~\nregex");
  });
  it("returns the source when the term is blank or special characters are typed", () => {
    expect(markSearchTerm("abc", "  ")).toBe("abc");
    expect(markSearchTerm("a (b) c", "(b)")).toBe("a **(b)** c");
  });
  it("leaves bold text, links and math alone", () => {
    const written = "The **Axolotl in a Nutshell:** see [it](https://axolotl.org/a) and $axolotl^2$ or $$axolotl$$";
    expect(markSearchTerm(written, "axolotl")).toBe(written);
    expect(markSearchTerm("**Bold** then axolotl **bold**", "axolotl")).toBe("**Bold** then **axolotl** **bold**");
    expect(markSearchTerm("[the axolotl](https://a.b)", "axolotl")).toBe("[the axolotl](https://a.b)");
    expect(markSearchTerm("it costs $5, the axolotl, or $10", "axolotl")).toBe("it costs $5, the **axolotl**, or $10");
  });
  it("keeps the emphasis around the term", () => {
    const [block] = parseMarkdown(markSearchTerm("An *old axolotl* here", "axolotl"));
    expect(block).toEqual({
      type: "paragraph",
      children: [
        { type: "text", value: "An " },
        { type: "italic", value: "old " },
        { type: "bold", value: "axolotl", isItalic: true },
        { type: "text", value: " here" },
      ],
    });
  });
  it("does not mark a marker", () => {
    expect(markSearchTerm("a **b** c", "**")).toBe("a **b** c");
  });
});
