import {
  extendStepStarts,
  parseThinkingSteps,
  stepSeconds,
} from "@/modules/chat/lib/thinkingSteps";

describe("parseThinkingSteps", () => {
  it("reads bold and heading titles with the paragraphs under them", () => {
    const text =
      "**Ruling out the easy divisors**\n\n**Trying 7, 11 and 13:**\n\n7 × 143 = 1,001.\n\nThen 143 = 11 × 13.\n\n## Looking for a neat example";
    expect(parseThinkingSteps(text)).toEqual([
      { title: "Ruling out the easy divisors", lines: [] },
      {
        title: "Trying 7, 11 and 13",
        lines: ["7 × 143 = 1,001.", "Then 143 = 11 × 13."],
      },
      { title: "Looking for a neat example", lines: [] },
    ]);
  });
  it("is null for plain reasoning and for text that opens untitled", () => {
    expect(parseThinkingSteps("Late October in Lisbon: mild.\n\nSo a jacket.")).toBeNull();
    expect(parseThinkingSteps("Intro first.\n\n**Then a title**")).toBeNull();
    expect(parseThinkingSteps("")).toBeNull();
  });
});

describe("extendStepStarts", () => {
  it("records only the steps that are new", () => {
    expect(extendStepStarts([10], 3, 50)).toEqual([10, 50, 50]);
    expect(extendStepStarts([10, 20], 2, 50)).toEqual([10, 20]);
  });
});

describe("stepSeconds", () => {
  it("measures each step to the next start and the last to the end", () => {
    expect(stepSeconds([0, 2000, 5000], 3, 6000)).toEqual([2, 3, 1]);
  });
  it("is null where nothing was recorded", () => {
    expect(stepSeconds([], 2, 6000)).toEqual([null, null]);
    expect(stepSeconds([0, 2000], 2, null)).toEqual([2, null]);
  });
});
