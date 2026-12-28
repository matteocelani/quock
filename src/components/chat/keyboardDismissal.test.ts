import { renderHook } from "@testing-library/react-native";
import { Keyboard, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { dismissKeyboardOnFlick, useComposerPullDown } from "@/components/chat/keyboardDismissal";
import { KEYBOARD_FLICK_VELOCITY } from "@/modules/chat/constants";

const release = (y: number): NativeSyntheticEvent<NativeScrollEvent> =>
  ({ nativeEvent: { velocity: { x: 0, y } } }) as NativeSyntheticEvent<NativeScrollEvent>;

describe("keyboard dismissal", () => {
  let dismiss: jest.SpyInstance;
  beforeEach(() => {
    dismiss = jest.spyOn(Keyboard, "dismiss").mockImplementation(() => undefined);
  });
  afterEach(() => dismiss.mockRestore());

  it("dismisses on a downward flick of the thread, not on an upward one", () => {
    dismissKeyboardOnFlick(release(KEYBOARD_FLICK_VELOCITY));
    expect(dismiss).not.toHaveBeenCalled();
    dismissKeyboardOnFlick(release(-KEYBOARD_FLICK_VELOCITY));
    expect(dismiss).toHaveBeenCalledTimes(1);
  });

  it("dismisses once a pull on the composer has started", () => {
    const { result } = renderHook(() => useComposerPullDown(true));
    const { onStart } = result.current.handlers;
    onStart?.({} as Parameters<NonNullable<typeof onStart>>[0]);
    expect(dismiss).toHaveBeenCalledTimes(1);
  });
});
