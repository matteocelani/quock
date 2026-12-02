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
  it("returns the source when the term is blank or special characters are typed", () => {
    expect(markSearchTerm("abc", "  ")).toBe("abc");
    expect(markSearchTerm("a (b) c", "(b)")).toBe("a **(b)** c");
  });
});
