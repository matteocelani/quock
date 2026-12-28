import { renderHook } from "@testing-library/react-native";
import type { KeyboardHandler, NativeEvent } from "react-native-keyboard-controller";
import { useComposerLift } from "@/components/chat/useComposerLift";

const HEIGHT = 336;
const PAD_GIVEN_BACK = 26;
let mockHandler: KeyboardHandler = {};
let mockSettledHeight = 0;

jest.mock("react-native-keyboard-controller", () => ({
  useKeyboardHandler: (handler: KeyboardHandler): void => {
    mockHandler = handler;
  },
}));
jest.mock("@/lib/device/settledKeyboard", () => ({
  useSettledKeyboard: (select: (k: { height: number }) => unknown): unknown => select({ height: mockSettledHeight }),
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
  beforeEach(() => {
    mockSettledHeight = 0;
  });

  it("rides the keyboard frame by frame", () => {
    const lift = setup(true);
    mockHandler.onStart?.(event(HEIGHT));
    expect(lift()).toEqual({ paddingBottom: 0 });
    mockHandler.onMove?.(event(HEIGHT / 2));
    expect(lift()).toEqual({ paddingBottom: (HEIGHT - PAD_GIVEN_BACK) / 2 });
    mockHandler.onEnd?.(event(HEIGHT));
    expect(lift()).toEqual({ paddingBottom: HEIGHT - PAD_GIVEN_BACK });
  });

  it("clears the keyboard when it announced itself but no frame or end followed", () => {
    const lift = setup(true);
    mockHandler.onStart?.(event(HEIGHT));
    mockSettledHeight = HEIGHT;
    expect(lift()).toEqual({ paddingBottom: HEIGHT - PAD_GIVEN_BACK });
    mockSettledHeight = 0;
    expect(lift()).toEqual({ paddingBottom: 0 });
  });

  it("stays put for another field's keyboard", () => {
    const lift = setup(false);
    mockHandler.onEnd?.(event(HEIGHT));
    expect(lift()).toEqual({ paddingBottom: 0 });
  });
});
