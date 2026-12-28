import { act, renderHook } from "@testing-library/react-native";
import { isKeyboardUpOrComing, LOST_SETTLE_GRACE_MS, useKeyboardSettled, useSettledKeyboard, type SettledKeyboard } from "@/lib/device/settledKeyboard";

const HEIGHT = 336;
const DURATION_MS = 250;
type Handler = (e: { height: number; duration: number }) => void;

jest.mock("react-native-keyboard-controller", () => {
  const handlers: Record<string, Handler> = {};
  return {
    handlers,
    KeyboardController: { isVisible: (): boolean => false, state: (): { height: number } => ({ height: 0 }) },
    KeyboardEvents: {
      addListener: (name: string, handler: Handler): void => {
        handlers[name] = handler;
      },
    },
  };
});

const { handlers } = jest.requireMock<{ handlers: Record<string, Handler> }>("react-native-keyboard-controller");
const emit = (name: string, height: number): void => act(() => handlers[name]?.({ height, duration: DURATION_MS }));
const wait = (ms: number): void => act(() => jest.advanceTimersByTime(ms));
const read = (): (() => SettledKeyboard) => {
  const { result } = renderHook(() => useSettledKeyboard((k) => k));
  return () => result.current;
};

describe("useSettledKeyboard", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    emit("keyboardDidHide", 0);
    jest.useRealTimers();
  });

  it("follows the closing events as they come", () => {
    const keyboard = read();
    emit("keyboardWillShow", HEIGHT);
    expect(keyboard().isVisible).toBe(false);
    emit("keyboardDidShow", HEIGHT);
    expect(keyboard()).toEqual({ isVisible: true, height: HEIGHT });
    emit("keyboardWillHide", 0);
    emit("keyboardDidHide", 0);
    expect(keyboard()).toEqual({ isVisible: false, height: 0 });
  });

  it("takes an announced show as done when its end is never reported", () => {
    const keyboard = read();
    emit("keyboardWillShow", HEIGHT);
    wait(DURATION_MS + LOST_SETTLE_GRACE_MS);
    expect(keyboard()).toEqual({ isVisible: true, height: HEIGHT });
  });

  it("takes an announced hide as done when its end is never reported", () => {
    const keyboard = read();
    emit("keyboardDidShow", HEIGHT);
    emit("keyboardWillHide", 0);
    wait(DURATION_MS + LOST_SETTLE_GRACE_MS);
    expect(keyboard().isVisible).toBe(false);
  });

  it("drops a show that a hide overtook", () => {
    const keyboard = read();
    emit("keyboardWillShow", HEIGHT);
    emit("keyboardWillHide", 0);
    wait(DURATION_MS + LOST_SETTLE_GRACE_MS);
    expect(keyboard().isVisible).toBe(false);
  });

  it("does not count the empty keyboard a hardware one brings as visible", () => {
    const keyboard = read();
    emit("keyboardDidShow", 0);
    expect(keyboard().isVisible).toBe(false);
  });

  it("tells of a settle at the height it already had, without rendering its readers", () => {
    emit("keyboardDidShow", HEIGHT);
    const onSettle = jest.fn();
    let renders = 0;
    renderHook(() => {
      renders += 1;
      useKeyboardSettled(onSettle);
      return useSettledKeyboard((k) => k);
    });
    expect(onSettle.mock.calls).toEqual([[HEIGHT]]);
    emit("keyboardWillShow", HEIGHT);
    wait(DURATION_MS + LOST_SETTLE_GRACE_MS);
    expect(onSettle.mock.calls).toEqual([[HEIGHT], [HEIGHT]]);
    expect(renders).toBe(1);
  });

  it("leaves an ordinary move time for its own end", () => {
    // UIKit's keyboard spring settles in 600 ms while the notification announces 250.
    const SPRING_SETTLE_MS = 600;
    const onSettle = jest.fn();
    renderHook(() => useKeyboardSettled(onSettle));
    emit("keyboardWillShow", HEIGHT);
    wait(SPRING_SETTLE_MS);
    expect(onSettle).toHaveBeenCalledTimes(1);
  });

  it("counts a keyboard on its way up, not one that is leaving for good", () => {
    expect(isKeyboardUpOrComing()).toBe(false);
    emit("keyboardWillShow", HEIGHT);
    expect(isKeyboardUpOrComing()).toBe(true);
    emit("keyboardWillHide", 0);
    expect(isKeyboardUpOrComing()).toBe(false);
  });
});
