import { act, renderHook } from "@testing-library/react-native";
import { useTailPin } from "@/components/chat/useTailPin";
import { LANDING_SETTLE_MS } from "@/modules/chat/constants";

const mockMacBuild = { IS_MAC_BUILD: true };
jest.mock("@/lib/device/macBuild", () => ({
  get IS_MAC_BUILD(): boolean {
    return mockMacBuild.IS_MAC_BUILD;
  },
}));

interface Props {
  isStreaming: boolean;
  bottomInset: number;
}

const INSET = 96;

function mount(isStreaming: boolean, isOpening = false) {
  const scrollToEnd = jest.fn();
  const isAtBottomRef = { current: true };
  const isDraggingRef = { current: false };
  const touchedAtRef = { current: 0 };
  const isOpeningRef = { current: isOpening };
  const listRef = { current: { scrollToEnd } };
  const hook = renderHook(
    (props: Props) =>
      useTailPin({ listRef, isAtBottomRef, isDraggingRef, touchedAtRef, isOpeningRef, ...props }),
    { initialProps: { isStreaming, bottomInset: INSET } },
  );
  act(() => jest.runOnlyPendingTimers());
  scrollToEnd.mockClear();
  const land = (): void =>
    hook.rerender({ isStreaming: false, bottomInset: INSET });
  const grow = (): void => act(() => hook.result.current.followHeight());
  return { ...hook, scrollToEnd, isAtBottomRef, isDraggingRef, touchedAtRef, isOpeningRef, land, grow };
}

describe("useTailPin", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it("follows every new line of a streaming reply", () => {
    const { scrollToEnd, isAtBottomRef, grow } = mount(true);
    grow();
    grow();
    expect(scrollToEnd).toHaveBeenCalledTimes(2);
    isAtBottomRef.current = false;
    grow();
    expect(scrollToEnd).toHaveBeenCalledTimes(2);
  });

  it("stays at the end while a Mac window is resized, and leaves a reader who is not there alone", () => {
    const { result, scrollToEnd, isAtBottomRef, grow } = mount(false);
    act(() => result.current.followViewport());
    expect(scrollToEnd).not.toHaveBeenCalled();
    act(() => result.current.followViewport());
    grow();
    expect(scrollToEnd).toHaveBeenCalledTimes(2);
    isAtBottomRef.current = false;
    act(() => result.current.followViewport());
    expect(scrollToEnd).toHaveBeenCalledTimes(2);
  });

  it("does not follow a changed viewport on a phone", () => {
    mockMacBuild.IS_MAC_BUILD = false;
    const { result, scrollToEnd } = mount(false);
    act(() => result.current.followViewport());
    act(() => result.current.followViewport());
    mockMacBuild.IS_MAC_BUILD = true;
    expect(scrollToEnd).not.toHaveBeenCalled();
  });

  it("lets what a tap opens grow in place while a reply streams, then follows again", () => {
    const { result, scrollToEnd, grow } = mount(true);
    act(() => result.current.releaseLanding());
    grow();
    expect(scrollToEnd).not.toHaveBeenCalled();
    jest.advanceTimersByTime(LANDING_SETTLE_MS);
    grow();
    expect(scrollToEnd).toHaveBeenCalledTimes(1);
  });

  it("follows the height for a moment after a reply lands, and no longer", () => {
    const { scrollToEnd, land, grow } = mount(true);
    land();
    grow();
    jest.advanceTimersByTime(LANDING_SETTLE_MS - 1);
    grow();
    expect(scrollToEnd).toHaveBeenCalledTimes(2);
    expect(scrollToEnd).toHaveBeenLastCalledWith({ animated: false });
    jest.advanceTimersByTime(1);
    grow();
    expect(scrollToEnd).toHaveBeenCalledTimes(2);
  });

  it("leaves a reader who scrolled up, or is dragging, where they are", () => {
    const { scrollToEnd, isAtBottomRef, isDraggingRef, land, grow } =
      mount(true);
    land();
    isAtBottomRef.current = false;
    grow();
    isAtBottomRef.current = true;
    isDraggingRef.current = true;
    grow();
    expect(scrollToEnd).not.toHaveBeenCalled();
  });

  it("lets go at the first touch", () => {
    const { result, scrollToEnd, land, grow } = mount(true);
    land();
    act(() => result.current.releaseLanding());
    grow();
    expect(scrollToEnd).not.toHaveBeenCalled();
  });

  it("follows a landing again once the reader is back at the end", () => {
    const { result, scrollToEnd, touchedAtRef, land, grow } = mount(true);
    act(() => result.current.releaseLanding());
    touchedAtRef.current = 0;
    land();
    grow();
    expect(scrollToEnd).toHaveBeenCalledTimes(1);
    act(() => result.current.releaseLanding());
    grow();
    expect(scrollToEnd).toHaveBeenCalledTimes(1);
    touchedAtRef.current = 0;
    grow();
    expect(scrollToEnd).toHaveBeenCalledTimes(2);
  });

  it("does nothing where no reply landed", () => {
    const { scrollToEnd, grow } = mount(false);
    grow();
    expect(scrollToEnd).not.toHaveBeenCalled();
  });

  it("glides along when the keyboard changes the room below", () => {
    const { rerender, scrollToEnd } = mount(false);
    rerender({ isStreaming: false, bottomInset: INSET * 2 });
    act(() => jest.runOnlyPendingTimers());
    expect(scrollToEnd).toHaveBeenCalledWith({ animated: true });
  });

  it("leaves an opening thread alone, then keeps it at its end while it settles", () => {
    const { rerender, scrollToEnd, isOpeningRef, grow } = mount(false, true);
    rerender({ isStreaming: false, bottomInset: INSET + 40 });
    grow();
    act(() => jest.advanceTimersByTime(20));
    expect(scrollToEnd).not.toHaveBeenCalled();
    isOpeningRef.current = false;
    grow();
    expect(scrollToEnd).toHaveBeenCalledWith({ animated: false });
  });
});
