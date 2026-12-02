import {
  TEXT_ACTIONS,
  currentInstruction,
  instructionToStore,
  isInstructionChanged,
  parseTextAction,
} from "@/modules/settings/lib/textActions";

const DEFAULT = TEXT_ACTIONS.deepDive.defaultText;

describe("textActions", () => {
  it("reads the route parameter only when it names an action", () => {
    expect(parseTextAction("deepDive")).toBe("deepDive");
    expect(parseTextAction("webSearch")).toBe("webSearch");
    expect(parseTextAction("other")).toBeNull();
    expect(parseTextAction(undefined)).toBeNull();
  });

  it("falls back to the shipped wording while nothing is stored", () => {
    expect(currentInstruction(null, DEFAULT)).toBe(DEFAULT);
    expect(currentInstruction("Mine", DEFAULT)).toBe("Mine");
  });

  it("offers Save only for a real change", () => {
    expect(isInstructionChanged(DEFAULT, null, DEFAULT)).toBe(false);
    expect(isInstructionChanged(`  ${DEFAULT} `, null, DEFAULT)).toBe(false);
    expect(isInstructionChanged("Mine", null, DEFAULT)).toBe(true);
    expect(isInstructionChanged("Mine", "Mine", DEFAULT)).toBe(false);
  });

  it("stores the shipped wording and a blank field as none", () => {
    expect(instructionToStore(DEFAULT, DEFAULT)).toBeNull();
    expect(instructionToStore("   ", DEFAULT)).toBeNull();
    expect(instructionToStore(" Mine ", DEFAULT)).toBe("Mine");
  });
});
