import { shouldCollapseUserMessage } from "@/modules/chat/lib/collapseMessage";
import { USER_MESSAGE_COLLAPSE_CHARS, USER_MESSAGE_COLLAPSE_LINES } from "@/modules/chat/constants";

describe("shouldCollapseUserMessage", () => {
  it("leaves a short message whole", () => {
    expect(shouldCollapseUserMessage("Hello there")).toBe(false);
  });
  it("folds a message past the character budget", () => {
    expect(shouldCollapseUserMessage("a".repeat(USER_MESSAGE_COLLAPSE_CHARS + 1))).toBe(true);
    expect(shouldCollapseUserMessage("a".repeat(USER_MESSAGE_COLLAPSE_CHARS))).toBe(false);
  });
  it("folds a message with many short lines", () => {
    expect(shouldCollapseUserMessage("x\n".repeat(USER_MESSAGE_COLLAPSE_LINES))).toBe(true);
  });
});
