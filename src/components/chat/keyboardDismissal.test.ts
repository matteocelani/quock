import { renderHook } from "@testing-library/react-native";
import {
  Keyboard,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type TextInputSelectionChangeEvent,
} from "react-native";
import { State, type GestureStateManager, type GestureTouchEvent } from "react-native-gesture-handler";
import { dismissKeyboardOnFlick, useComposerPullDown, type ComposerPullDown } from "@/components/chat/keyboardDismissal";
import { COMPOSER_PULL_DOUBLE_TAP_MS, COMPOSER_PULL_MAX_HOLD_MS, KEYBOARD_FLICK_VELOCITY } from "@/modules/chat/constants";

let mockIsKeyboardUp = true;
jest.mock("@/lib/device/settledKeyboard", () => ({ isKeyboardUpOrComing: (): boolean => mockIsKeyboardUp }));
// The library's mock makes a new shared value on every render; the hook relies on one that lasts.
jest.mock("react-native-reanimated", () => {
  const ReactRuntime = jest.requireActual<typeof import("react")>("react");
  return {
    ...jest.requireActual<object>("react-native-reanimated/mock"),
    useSharedValue: <Value,>(initial: Value): { value: Value } => ReactRuntime.useRef({ value: initial }).current,
  };
});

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

  it("does nothing on a flick with no keyboard on screen", () => {
    mockIsKeyboardUp = false;
    dismissKeyboardOnFlick(release(-KEYBOARD_FLICK_VELOCITY));
    mockIsKeyboardUp = true;
    expect(dismiss).not.toHaveBeenCalled();
  });

  describe("a pull down on the composer", () => {
    const BAR_TOP = 40;
    const MAX_FIELD_HEIGHT = 176;
    const setUp = (): { pull: ComposerPullDown; rerender: (isEmpty: boolean) => void } => {
      const { result, rerender } = renderHook(
        ({ isEmpty }: { isEmpty: boolean }) => useComposerPullDown({ isEnabled: true, barTop: BAR_TOP, isEmpty, maxFieldHeight: MAX_FIELD_HEIGHT }),
        { initialProps: { isEmpty: false } },
      );
      return { pull: result.current, rerender: (isEmpty) => rerender({ isEmpty }) };
    };
    const select = (start: number, end: number): TextInputSelectionChangeEvent =>
      ({ nativeEvent: { selection: { start, end } } }) as TextInputSelectionChangeEvent;
    // Puts a finger down at y, holds it, then moves it; true when the pan was told to give up.
    const isGivenUp = ({ card }: ComposerPullDown, y: number, heldMs = 0, onHeld?: () => void): boolean => {
      jest.advanceTimersByTime(COMPOSER_PULL_DOUBLE_TAP_MS);
      const fail = jest.fn();
      const manager = { fail } as unknown as GestureStateManager;
      const touch = { changedTouches: [{ y }], state: State.BEGAN } as unknown as GestureTouchEvent;
      card.handlers.onTouchesDown?.(touch, manager);
      jest.advanceTimersByTime(heldMs);
      onHeld?.();
      card.handlers.onTouchesMove?.(touch, manager);
      return fail.mock.calls.length > 0;
    };
    const ON_TEXT = BAR_TOP - 1;
    const ON_BAR = BAR_TOP + 1;
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it("dismisses once it has started", () => {
      const { onStart } = setUp().pull.card.handlers;
      onStart?.({} as Parameters<NonNullable<typeof onStart>>[0]);
      expect(dismiss).toHaveBeenCalledTimes(1);
    });

    it("may start on the text until the field is tall enough to scroll", () => {
      const { pull } = setUp();
      pull.noteFieldHeight(MAX_FIELD_HEIGHT - 1);
      expect(isGivenUp(pull, ON_TEXT)).toBe(false);
      pull.noteFieldHeight(MAX_FIELD_HEIGHT);
      expect(isGivenUp(pull, ON_TEXT)).toBe(true);
      expect(isGivenUp(pull, ON_BAR)).toBe(false);
    });

    it("leaves a held touch on the text to the caret and the loupe", () => {
      const { pull } = setUp();
      expect(isGivenUp(pull, ON_TEXT, COMPOSER_PULL_MAX_HOLD_MS)).toBe(false);
      expect(isGivenUp(pull, ON_TEXT, COMPOSER_PULL_MAX_HOLD_MS + 1)).toBe(true);
      expect(isGivenUp(pull, ON_BAR, COMPOSER_PULL_MAX_HOLD_MS + 1)).toBe(false);
    });

    it("leaves the text alone while some of it is selected, until the field is emptied", () => {
      const { pull, rerender } = setUp();
      pull.noteSelection(select(2, 6));
      expect(isGivenUp(pull, ON_TEXT)).toBe(true);
      pull.noteSelection(select(6, 6));
      expect(isGivenUp(pull, ON_TEXT)).toBe(false);
      pull.noteSelection(select(0, 6));
      rerender(true);
      expect(isGivenUp(pull, ON_TEXT)).toBe(false);
    });

    it("gives way once the caret moves under the finger", () => {
      const { pull } = setUp();
      const moveCaret = (): void => pull.noteSelection(select(3, 3));
      expect(isGivenUp(pull, ON_TEXT, 0, moveCaret)).toBe(true);
      expect(isGivenUp(pull, ON_BAR, 0, moveCaret)).toBe(false);
      expect(isGivenUp(pull, ON_TEXT)).toBe(false);
    });

    it("gives way to the second touch of a double tap on the text", () => {
      const { pull } = setUp();
      const fail = jest.fn();
      const tap = (y: number): void => {
        const touch = { changedTouches: [{ y }], state: State.BEGAN } as unknown as GestureTouchEvent;
        pull.card.handlers.onTouchesDown?.(touch, { fail } as unknown as GestureStateManager);
      };
      tap(ON_BAR);
      tap(ON_TEXT);
      expect(fail).not.toHaveBeenCalled();
      jest.advanceTimersByTime(COMPOSER_PULL_DOUBLE_TAP_MS - 1);
      tap(ON_TEXT);
      expect(fail).toHaveBeenCalledTimes(1);
    });

    it("runs beside the text view's own recognizers", () => {
      const { pull } = setUp();
      expect(pull.field?.config.simultaneousWith).toEqual([pull.card]);
    });
  });
});
