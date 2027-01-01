import { parseMarkdown } from "@/lib/markdown/parseMarkdown";
import { blockToSelectable } from "@/lib/markdown/selectableDoc";

jest.mock("@/lib/device/macBuild", () => ({ IS_MAC_BUILD: true }));

function linesOf(source: string): string[] {
  return parseMarkdown(source).flatMap((block) =>
    (blockToSelectable(block) ?? []).map(({ runs }) => runs.map(({ text }) => text).join("")),
  );
}

describe("line breaks inside a paragraph, on the Mac", () => {
  it("keeps the lines of a poem, however the model breaks them", () => {
    const lines = ["Steam lifts,", "the kitchen is blue.", "It is day."];
    expect(linesOf(lines.join("\n"))).toEqual(lines);
    expect(linesOf(lines.join("  \n"))).toEqual(lines);
    expect(linesOf(lines.join("\\\n"))).toEqual(lines);
  });

  it("puts no gap between them, and the paragraph's own after the last", () => {
    const [block] = parseMarkdown("one\ntwo");
    expect(blockToSelectable(block)?.map(({ spacingAfter }) => spacingAfter)).toEqual([0, undefined]);
  });

  it("reads emphasis beside and across a break", () => {
    expect(parseMarkdown("**Name**\n*Ada\nLovelace*")).toEqual([
      {
        type: "paragraph",
        children: [
          { type: "bold", value: "Name" },
          { type: "text", value: "\n" },
          { type: "italic", value: "Ada\nLovelace" },
        ],
      },
    ]);
    expect(linesOf("two *\nthree * four")).toEqual(["two *", "three * four"]);
  });

  it("lets no break into code, links or equations", () => {
    expect(linesOf("run `npm\ninstall` or read [the\ndocs](https://example.com)")).toEqual(["run npm install or read the docs"]);
    expect(parseMarkdown("Then $$a +\nb$$\ndone.")).toEqual([
      { type: "paragraph", children: [{ type: "text", value: "Then " }] },
      { type: "math", value: "a + b" },
      { type: "paragraph", children: [{ type: "text", value: "done." }] },
    ]);
  });
});
