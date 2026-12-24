import { parseMarkdown } from "@/lib/markdown/parseMarkdown";
import { hasWideOrderedList } from "@/modules/chat/lib/orderedMarkers";

describe("hasWideOrderedList", () => {
  it("reads a list that starts past 9 as wide", () => {
    expect(hasWideOrderedList(parseMarkdown("9. a\n10. b"))).toBe(true);
    expect(hasWideOrderedList(parseMarkdown("1. a\n2. b"))).toBe(false);
  });

  it("finds a wide list inside a quote", () => {
    expect(hasWideOrderedList(parseMarkdown("> 9. a\n> 10. b"))).toBe(true);
  });

  it("applies one reply-wide decision to separate and nested lists", () => {
    const blocks = parseMarkdown("1. a\n\n> 9. b\n> 10. c\n\n1. d");
    expect(hasWideOrderedList(blocks)).toBe(true);
  });
});
