import { renderHook } from "@testing-library/react-native";
import { runMacCommand } from "@/components/mac/commandRegistry";
import { threadKeyCommand, type ThreadKeysOptions, useThreadKeys } from "@/components/mac/thread/useThreadKeys";
import { macThread } from "@/lib/design/tokens/components/macThread";
import type { MacKey } from "@/lib/mac/MacKeys";

jest.mock("@/lib/device/macBuild", () => ({ IS_MAC_BUILD: true }));

const VIEWPORT = 600;
const COVERED = 160;
const PAGE = VIEWPORT - COVERED - macThread.pageOverlap;

function setUp(offset: number) {
  const scrollToOffset = jest.fn();
  const setFollow = jest.fn();
  const scrollToLatest = jest.fn();
  const list = {
    getAbsoluteLastScrollOffset: () => offset,
    getFirstItemOffset: () => 0,
    getChildContainerDimensions: () => ({ height: 3000, width: 700 }),
    scrollToOffset,
  };
  const options = {
    listRef: { current: list },
    viewportRef: { current: VIEWPORT },
    coveredHeight: COVERED,
    setFollow,
    scrollToLatest,
  } as unknown as ThreadKeysOptions;
  return { hook: renderHook(() => useThreadKeys(options)), scrollToOffset, setFollow, scrollToLatest };
}

describe("useThreadKeys", () => {
  it.each<[MacKey, number]>([
    ["space", 1000 + PAGE],
    ["pageDown", 1000 + PAGE],
    ["shiftSpace", 1000 - PAGE],
    ["pageUp", 1000 - PAGE],
    ["home", 0],
  ])("moves the thread on %s and stops following the reply", async (key, offset) => {
    const { hook, scrollToOffset, setFollow } = setUp(1000);
    (await hook).result.current(key);
    expect(scrollToOffset).toHaveBeenCalledWith({ offset, animated: true });
    expect(setFollow).toHaveBeenCalledWith(false);
  });

  it("goes to the latest on End, and on a page that would pass it", async () => {
    const { hook, scrollToOffset, scrollToLatest } = setUp(2300);
    const { result } = await hook;
    result.current("end");
    result.current("pageDown");
    expect(scrollToLatest).toHaveBeenCalledTimes(2);
    expect(scrollToOffset).not.toHaveBeenCalled();
  });

  it("answers the composer under it", async () => {
    const { hook, scrollToOffset } = setUp(0);
    await hook;
    expect(runMacCommand(threadKeyCommand("pageDown"))).toBe(true);
    expect(scrollToOffset).toHaveBeenCalled();
  });
});
