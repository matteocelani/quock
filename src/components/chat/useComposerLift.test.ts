import { renderHook } from "@testing-library/react-native";
import type { KeyboardHandler, NativeEvent } from "react-native-keyboard-controller";
import { useComposerLift } from "@/components/chat/useComposerLift";

const HEIGHT = 336;
const PAD_GIVEN_BACK = 26;
let mockHandler: KeyboardHandler = {};
let mockSettle: (height: number) => void = () => undefined;

jest.mock("react-native-keyboard-controller", () => ({
  KeyboardController: { isVisible: (): boolean => false },
  KeyboardEvents: { addListener: jest.fn() },
  useKeyboardHandler: (handler: KeyboardHandler): void => {
    mockHandler = handler;
  },
}));
let mockGap = 0;
jest.mock("@/lib/device/windowFold", () => ({
  gapBelowWindow: (): number => mockGap,
  subscribeToWindow: (): (() => void) => () => undefined,
  useGapBelowWindow: (): number => mockGap,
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
    ...jest.requireActual("react-native-reanimated/mock"),
    useSharedValue: <Value,>(initial: Value): { value: Value } => ReactRuntime.useRef({ value: initial }).current,
    useAnimatedStyle: <Style,>(updater: () => Style): Style => updater(),
    withTiming: (toValue: number): number => toValue,
  };
});

const event = (height: number): NativeEvent => ({ height, progress: height / HEIGHT, duration: 0, target: 1 }) as NativeEvent;

function setup(isOwner: boolean): () => unknown {
  const { result, rerender } = renderHook(() => useComposerLift(isOwner, PAD_GIVEN_BACK));
  return () => {
    rerender({});
    rerender({});
    return result.current;
  };
}

describe("useComposerLift", () => {
  it("rides the keyboard frame by frame", () => {
    const lift = setup(true);
    mockHandler.onStart?.(event(HEIGHT));
    expect(lift()).toEqual({ paddingBottom: 0 });
    mockHandler.onMove?.(event(HEIGHT / 2));
    expect(lift()).toEqual({ paddingBottom: (HEIGHT - PAD_GIVEN_BACK) / 2 });
    mockHandler.onEnd?.(event(HEIGHT));
    expect(lift()).toEqual({ paddingBottom: HEIGHT - PAD_GIVEN_BACK });
  });

  it("lifts by what the keyboard covers of a window that ends above the display's bottom", () => {
    mockGap = HEIGHT / 2;
    const lift = setup(true);
    mockHandler.onStart?.(event(HEIGHT));
    mockHandler.onMove?.(event(HEIGHT / 2));
    expect(lift()).toEqual({ paddingBottom: 0 });
    mockHandler.onEnd?.(event(HEIGHT));
    expect(lift()).toEqual({ paddingBottom: HEIGHT / 2 - PAD_GIVEN_BACK });
    mockGap = 0;
  });

  it("clears the keyboard when it announced itself but no frame or end followed", () => {
    const lift = setup(true);
    mockHandler.onStart?.(event(HEIGHT));
    mockSettle(HEIGHT);
    expect(lift()).toEqual({ paddingBottom: HEIGHT - PAD_GIVEN_BACK });
    mockHandler.onStart?.(event(0));
    mockSettle(0);
    expect(lift()).toEqual({ paddingBottom: 0 });
  });

  it("comes back up when a move stopped halfway and the keyboard settled where it was", () => {
    const lift = setup(true);
    mockHandler.onStart?.(event(HEIGHT));
    mockHandler.onEnd?.(event(HEIGHT));
    mockHandler.onStart?.(event(0));
    mockHandler.onMove?.(event(HEIGHT / 2));
    mockHandler.onStart?.(event(HEIGHT));
    mockSettle(HEIGHT);
    expect(lift()).toEqual({ paddingBottom: HEIGHT - PAD_GIVEN_BACK });
  });

  it("leaves a move that has just begun alone when an older settle lands late", () => {
    const lift = setup(true);
    mockHandler.onStart?.(event(HEIGHT));
    mockHandler.onEnd?.(event(HEIGHT));
    mockHandler.onStart?.(event(0));
    mockHandler.onMove?.(event(HEIGHT / 2));
    mockSettle(HEIGHT);
    expect(lift()).toEqual({ paddingBottom: (HEIGHT - PAD_GIVEN_BACK) / 2 });
  });

  it("knows the settled height again in the start event's single precision", () => {
    const lift = setup(true);
    const height = 335.6666666666667;
    mockHandler.onStart?.(event(Math.fround(height)));
    mockSettle(height);
    expect(lift()).toEqual({ paddingBottom: height - PAD_GIVEN_BACK });
  });

  it("stays put for another field's keyboard", () => {
    const lift = setup(false);
    mockHandler.onEnd?.(event(HEIGHT));
    expect(lift()).toEqual({ paddingBottom: 0 });
  });
});
