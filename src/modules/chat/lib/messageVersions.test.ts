import {
  isKeepableVersion,
  isPagerShown,
  rewriteScope,
  stepVersionIndex,
  turnsAfterReply,
  versionPagerState,
} from "@/modules/chat/lib/messageVersions";
import { asMessageId } from "@/lib/types/ids";
import type { MessageRole } from "@/lib/db/types";

const turn = (id: number, role: MessageRole) => ({
  id: asMessageId(id),
  role,
});
const CHAT = [
  turn(1, "user"),
  turn(2, "assistant"),
  turn(3, "user"),
  turn(4, "assistant"),
];

describe("versionPagerState", () => {
  it("hides the pager for a single version", () => {
    expect(versionPagerState(0, 1).isVisible).toBe(false);
  });

  it("labels one-based and switches off the arrow at each end", () => {
    expect(versionPagerState(1, 3)).toEqual({
      isVisible: true,
      label: "2 of 3",
      canGoPrevious: true,
      canGoNext: true,
    });
    expect(versionPagerState(2, 3).canGoNext).toBe(false);
    expect(versionPagerState(0, 3).canGoPrevious).toBe(false);
  });

  it("clamps a stale index instead of drawing 5 of 3", () => {
    expect(versionPagerState(9, 3).label).toBe("3 of 3");
    expect(versionPagerState(-2, 3).label).toBe("1 of 3");
  });
});

describe("stepVersionIndex", () => {
  it("steps within range and returns null at the ends", () => {
    expect(stepVersionIndex(1, 3, "previous")).toBe(0);
    expect(stepVersionIndex(1, 3, "next")).toBe(2);
    expect(stepVersionIndex(0, 3, "previous")).toBeNull();
    expect(stepVersionIndex(2, 3, "next")).toBeNull();
  });
});

describe("isKeepableVersion", () => {
  it("keeps only a landed, non-empty reply", () => {
    expect(isKeepableVersion({ status: "complete", content: "hi" })).toBe(true);
    expect(isKeepableVersion({ status: "complete", content: "" })).toBe(false);
    expect(isKeepableVersion({ status: "error", content: "hi" })).toBe(false);
    expect(isKeepableVersion({ status: "interrupted", content: "hi" })).toBe(
      false,
    );
  });
});

describe("isPagerShown", () => {
  it("needs several versions and a row nobody is writing", () => {
    expect(isPagerShown({ status: "complete", versionCount: 2 })).toBe(true);
    expect(isPagerShown({ status: "complete", versionCount: 1 })).toBe(false);
    expect(isPagerShown({ status: "streaming", versionCount: 2 })).toBe(false);
    expect(isPagerShown({ status: "pending", versionCount: 2 })).toBe(false);
    expect(isPagerShown({ status: "error", versionCount: 2 })).toBe(true);
  });
});

describe("turnsAfterReply and rewriteScope", () => {
  it("counts nothing after the last reply", () => {
    expect(turnsAfterReply(CHAT, asMessageId(4))).toBe(0);
    expect(rewriteScope(CHAT, asMessageId(4))).toBe("last");
  });

  it("counts the later turns after an older reply", () => {
    expect(turnsAfterReply(CHAT, asMessageId(2))).toBe(2);
    expect(rewriteScope(CHAT, asMessageId(2))).toBe("older");
  });

  it("treats an edited user turn with only its own reply after it as last", () => {
    expect(rewriteScope(CHAT, asMessageId(3))).toBe("last");
    expect(rewriteScope(CHAT, asMessageId(1))).toBe("older");
  });

  it("treats an unknown id or an unanswered last user turn as last", () => {
    expect(rewriteScope(CHAT, asMessageId(99))).toBe("last");
    expect(rewriteScope([turn(1, "user")], asMessageId(1))).toBe("last");
  });
});
