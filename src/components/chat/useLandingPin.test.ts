import { act, renderHook } from "@testing-library/react-native";
import { useLandingPin } from "@/components/chat/useLandingPin";
import { LANDING_SETTLE_MS } from "@/modules/chat/constants";

describe("useLandingPin", () => {
  const scrollToTail = jest.fn();
  const mount = (isStreaming: boolean) =>
    renderHook(
      (props: { isStreaming: boolean }) =>
        useLandingPin(props.isStreaming, scrollToTail),
      { initialProps: { isStreaming } },
    );

  beforeEach(() => {
    jest.useFakeTimers();
    scrollToTail.mockClear();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it("follows the height for a moment after a reply lands, and no longer", () => {
    const { result, rerender } = mount(true);
    act(() => result.current());
    expect(scrollToTail).not.toHaveBeenCalled();
    rerender({ isStreaming: false });
    act(() => result.current());
    jest.advanceTimersByTime(LANDING_SETTLE_MS - 1);
    act(() => result.current());
    expect(scrollToTail).toHaveBeenCalledTimes(2);
    jest.advanceTimersByTime(1);
    act(() => result.current());
    expect(scrollToTail).toHaveBeenCalledTimes(2);
  });

  it("leaves a thread that was not streaming alone", () => {
    const { result } = mount(false);
    act(() => result.current());
    expect(scrollToTail).not.toHaveBeenCalled();
  });

  it("stops as soon as the next reply starts", () => {
    const { result, rerender } = mount(true);
    rerender({ isStreaming: false });
    rerender({ isStreaming: true });
    act(() => result.current());
    expect(scrollToTail).not.toHaveBeenCalled();
  });
});
