import type { DbMessage } from "@/lib/db/types";
import { asMessageId } from "@/lib/types/ids";
import { turnsBefore } from "@/modules/chat/lib/turnsBefore";

function message(
  id: number,
  role: DbMessage["role"],
  status: DbMessage["status"] = "complete",
): DbMessage {
  return { id: asMessageId(id), role, status } as DbMessage;
}

describe("turnsBefore", () => {
  it("skips a failed reply when it looks for one to branch from", () => {
    const thread = [
      message(1, "user"),
      message(2, "assistant"),
      message(3, "user"),
      message(4, "assistant", "error"),
      message(5, "user"),
      message(6, "assistant", "error"),
    ];
    const { precedingUser, branchFromId } = turnsBefore(thread, 5);
    expect(precedingUser?.id).toBe(5);
    expect(branchFromId).toBe(2);
  });

  it("never looks at the turns that came after", () => {
    const thread = [
      message(1, "user"),
      message(2, "assistant"),
      message(3, "user"),
      message(4, "assistant", "error"),
      message(5, "user"),
      message(6, "assistant"),
    ];
    const { precedingUser, branchFromId } = turnsBefore(thread, 3);
    expect(precedingUser?.id).toBe(3);
    expect(branchFromId).toBe(2);
  });

  it("has nothing to offer at the start of a thread", () => {
    expect(turnsBefore([message(1, "assistant", "error")], 0)).toEqual({
      precedingUser: null,
      branchFromId: null,
    });
  });
});
