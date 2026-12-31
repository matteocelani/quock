import { componentLayout } from "@/lib/design/tokens";
import { threadTailPad } from "@/modules/chat/lib/threadTailPad";

const GAP = componentLayout.thread.turnGap;

describe("threadTailPad", () => {
  it("ends a finished reply's actions right at the composer", () => {
    expect(threadTailPad(120, false, [{ status: "error" }, { status: "complete" }])).toBe(120 - GAP);
  });

  it("keeps streaming text and an error's card a gap above it", () => {
    expect(threadTailPad(120, true, [{ status: "streaming" }])).toBe(120);
    expect(threadTailPad(120, false, [{ status: "error" }])).toBe(120);
  });

  it("never goes negative before the composer is measured", () => {
    expect(threadTailPad(0, false, [])).toBe(0);
  });
});
