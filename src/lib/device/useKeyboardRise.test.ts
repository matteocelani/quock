import { renderHook } from "@testing-library/react-native";
import type { KeyboardHandler, NativeEvent } from "react-native-keyboard-controller";
import { useKeyboardRise, type KeyboardRise } from "@/lib/device/useKeyboardRise";

const HEIGHT = 300;
const TALLER = 400;
let mockHandler: KeyboardHandler = {};
let mockSettle: (height: number) => void = () => undefined;

jest.mock("react-native-keyboard-controller", () => ({
  KeyboardController: { isVisible: (): boolean => false },
  KeyboardEvents: { addListener: jest.fn() },
  useKeyboardContext: (): unknown => ({ reanimated: { progress: { value: 0 }, height: { value: 0 } } }),
  useGenericKeyboardHandler: (handler: KeyboardHandler): void => {
    mockHandler = handler;
  },
}));
jest.mock("@/lib/device/settledKeyboard", () => ({
  ...jest.requireActual<object>("@/lib/device/settledKeyboard"),
  useKeyboardSettled: (onSettle: (height: number) => void): void => {
    mockSettle = onSettle;
  },
}));
jest.mock("react-native-reanimated", () => {
  const ReactRuntime = jest.requireActual<typeof import("react")>("react");
  return {
    ...jest.requireActual<object>("react-native-reanimated/mock"),
    useSharedValue: <Value,>(initial: Value): { value: Value } => ReactRuntime.useRef({ value: initial }).current,
    // Read when asked, as a derived value follows what it reads.
    useDerivedValue: <Value,>(derive: () => Value): { readonly value: Value } => ({
      get value(): Value {
        return derive();
      },
    }),
  };
});

const event = (height: number, progress: number): NativeEvent => ({ height, progress, duration: 0, target: 1 }) as NativeEvent;

function setup(): KeyboardRise {
  const { result } = renderHook(() => useKeyboardRise());
  mockHandler.onStart?.(event(HEIGHT, 1));
  mockHandler.onEnd?.(event(HEIGHT, 1));
  return result.current;
}

describe("useKeyboardRise", () => {
  it("keeps its place on screen when an open keyboard changes height", () => {
    const rise = setup();
    mockHandler.onStart?.(event(TALLER, 1));
    expect(rise.openHeight.value).toBe(TALLER);
    expect(rise.progress.value * rise.openHeight.value).toBeCloseTo(HEIGHT);
    mockHandler.onEnd?.(event(TALLER, 1));
    mockHandler.onStart?.(event(HEIGHT, 1));
    expect(rise.progress.value * rise.openHeight.value).toBeCloseTo(TALLER);
  });

  it("stops moving when a move that lost its end settles where it was", () => {
    const rise = setup();
    mockHandler.onStart?.(event(HEIGHT, 1));
    mockHandler.onMove?.(event(HEIGHT / 2, 0.5));
    mockSettle(HEIGHT);
    expect(rise.progress.value).toBe(1);
    expect(rise.isMoving.value).toBe(false);
  });

  it("leaves a hide that has just begun alone when the show's settle lands late", () => {
    const rise = setup();
    mockHandler.onStart?.(event(0, 0));
    mockHandler.onMove?.(event(HEIGHT / 2, 0.5));
    mockSettle(HEIGHT);
    expect(rise.progress.value).toBe(0.5);
    expect(rise.isMoving.value).toBe(true);
  });
});
