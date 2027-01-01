import { isTypedTab } from "@/components/mac/typedTab";

describe("isTypedTab", () => {
  it("knows a tab typed anywhere in the text", () => {
    expect(isTypedTab("", "\t")).toBe(true);
    expect(isTypedTab("one two", "one\t two")).toBe(true);
    expect(isTypedTab("a\tb", "a\tb\t")).toBe(true);
  });

  it("leaves letters, deletions and pasted tables alone", () => {
    expect(isTypedTab("one", "ones")).toBe(false);
    expect(isTypedTab("one\t", "one")).toBe(false);
    expect(isTypedTab("", "a\tb")).toBe(false);
    expect(isTypedTab("a\tb", "a\tbc")).toBe(false);
  });
});
