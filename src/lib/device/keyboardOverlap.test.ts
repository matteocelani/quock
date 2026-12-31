import { act, renderHook } from "@testing-library/react-native";
import { KeyboardEvents } from "react-native-keyboard-controller";
import { keyboardOverlap } from "@/lib/device/keyboardOverlap";
import { useSettledKeyboard } from "@/lib/device/settledKeyboard";

type Listener = (event: { height: number; duration: number }) => void;
let mockGap = 0;
const mockWindowListeners = new Set<() => void>();

jest.mock("@/lib/device/windowFold", () => ({
  gapBelowWindow: (): number => mockGap,
  subscribeToWindow: (listener: () => void): (() => void) => {
    mockWindowListeners.add(listener);
    return () => mockWindowListeners.delete(listener);
  },
}));
jest.mock("react-native-keyboard-controller", () => ({
  KeyboardController: { isVisible: (): boolean => false },
  KeyboardEvents: { addListener: jest.fn() },
}));

describe("a window that ends above the display's bottom", () => {
  it("is covered by the keyboard less the gap, never by less than nothing", () => {
    expect(keyboardOverlap(400, 0)).toBe(400);
    expect(keyboardOverlap(400, 282)).toBe(118);
    expect(keyboardOverlap(400, 500)).toBe(0);
  });

  it("follows the keyboard, and the window as it moves under it", () => {
    const calls = (KeyboardEvents.addListener as jest.Mock).mock.calls as [string, Listener][];
    const didShow = calls.find(([event]) => event === "keyboardDidShow")?.[1];
    mockGap = 282;
    const { result } = renderHook(() => useSettledKeyboard((k) => k));
    act(() => didShow?.({ height: 400, duration: 250 }));
    expect(result.current).toEqual({ isVisible: true, height: 118 });
    mockGap = 0;
    act(() => mockWindowListeners.forEach((listener) => listener()));
    expect(result.current).toEqual({ isVisible: true, height: 400 });
  });
});
