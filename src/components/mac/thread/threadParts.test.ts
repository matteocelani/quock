import { imageBox } from "@/components/mac/thread/imageBox";
import { macWaitText } from "@/components/mac/thread/MacWaitLine";
import { movedIndex } from "@/components/mac/thread/movedIndex";
import { replyMenu } from "@/components/mac/thread/replyMenu";
import { asChatId } from "@/lib/types/ids";

describe("replyMenu", () => {
  it("lists what the reply can do, in the order of its actions", () => {
    const { items } = replyMenu({ copy: jest.fn(), retry: jest.fn(), branch: jest.fn(), share: jest.fn() }, false);
    expect(items.map(({ title }) => title)).toEqual(["Copy", "Retry", "Branch", "Share…"]);
    expect(replyMenu({ copy: jest.fn(), share: jest.fn() }, false).items.map(({ id }) => id)).toEqual(["copy", "share"]);
  });

  it("dims all but Copy while the chat is busy, and runs the item pressed", () => {
    const copy = jest.fn();
    const menu = replyMenu({ copy, share: jest.fn() }, true);
    expect(menu.items.map(({ isDisabled }) => isDisabled)).toEqual([false, true]);
    menu.onItemPress("copy");
    menu.onItemPress("unknown");
    expect(copy).toHaveBeenCalledTimes(1);
  });
});

describe("movedIndex", () => {
  it("enters a list from either end and stops at both", () => {
    expect(movedIndex(-1, "down", 3)).toBe(0);
    expect(movedIndex(-1, "up", 3)).toBe(2);
    expect(movedIndex(2, "down", 3)).toBe(2);
    expect(movedIndex(0, "up", 3)).toBe(0);
    expect(movedIndex(-1, "down", 0)).toBe(-1);
  });
});

describe("imageBox", () => {
  it("fits the longer side and never enlarges", () => {
    expect(imageBox({ width: 4000, height: 3000 }, 160)).toEqual({ width: 160, height: 120 });
    expect(imageBox({ width: 300, height: 1200 }, 160)).toEqual({ width: 40, height: 160 });
    expect(imageBox({ width: 80, height: 40 }, 160)).toEqual({ width: 80, height: 40 });
    expect(imageBox(undefined, 160)).toEqual({ width: 160, height: 160 });
  });
});

describe("macWaitText", () => {
  it("says what the reply waits for", () => {
    expect(macWaitText({ kind: "loading", model: "qwen3:4b", isSlow: false }, undefined)).toBe("Loading qwen3:4b…");
    expect(macWaitText({ kind: "loading", model: "gemma4:27b", isSlow: true }, undefined)).toBe(
      "Loading gemma4:27b… Large models can take a few minutes.",
    );
    expect(macWaitText({ kind: "queued", model: "qwen3:4b", chatId: asChatId("1") }, "Kyoto in April")).toBe(
      "Waiting for the reply in “Kyoto in April”…",
    );
  });
});
