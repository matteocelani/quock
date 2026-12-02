import { excerptPrompt } from "@/modules/chat/lib/selectionPrompts";

describe("excerptPrompt", () => {
  it("puts the instruction, a blank line, then the excerpt in curly quotes", () => {
    expect(excerptPrompt("Expand on this:", "Guard it with a lock.")).toBe(
      "Expand on this:\n\n“Guard it with a lock.”",
    );
  });
});
