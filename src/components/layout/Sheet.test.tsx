import { act, render } from "@testing-library/react-native";
import React from "react";
import { withTiming } from "react-native-reanimated";
import { Sheet } from "@/components/layout/Sheet";
import { Text } from "@/components/ui/Text";

let mockIsReduced = false;
let mockShow: () => void = () => undefined;
let mockIsWindowOpen = false;
let mockLeave: (() => void) | undefined;

// The mock lacks persistent shared values and settles timings at once; a slide away is held here until the test ends it.
jest.mock("react-native-reanimated", () => ({
  ...jest.requireActual("react-native-reanimated/mock"),
  useSharedValue: <Value,>(initialValue: Value): { value: Value } =>
    jest.requireActual<typeof React>("react").useRef({ value: initialValue })
      .current,
  useReducedMotion: (): boolean => mockIsReduced,
  ReduceMotion: { Never: "never" },
  withTiming: jest.fn(
    (
      toValue: number,
      _config: unknown,
      onDone?: (isFinished: boolean) => void,
    ): number => {
      if (onDone) mockLeave = (): void => onDone(true);
      return toValue;
    },
  ),
}));
jest.mock("react-native-gesture-handler", () => ({
  ...jest.requireActual("react-native-gesture-handler"),
  GestureDetector: ({
    children,
  }: {
    children: React.ReactNode;
  }): React.ReactNode => children,
}));
jest.mock("react-native-keyboard-controller", () => ({
  useKeyboardState: (): number => 0,
}));
jest.mock("@/components/layout/Presenter", () => ({
  Presenter: ({
    isOpen,
    onShow,
  }: {
    isOpen: boolean;
    onShow: () => void;
  }): null => {
    mockIsWindowOpen = isOpen;
    mockShow = onShow;
    return null;
  },
}));
jest.mock("@/components/layout/presentation", () => ({
  usePresentation: (): object => ({ style: "sheet" }),
}));
jest.mock("@/lib/device/DeviceProvider", () => ({
  useDevice: (): object => ({
    insets: { top: 62, bottom: 34, left: 0, right: 0 },
    regions: { sheet: { x: 0, y: 0, width: 440, height: 956 } },
  }),
}));
jest.mock("@/lib/theme/ThemeContext", () => ({
  useTheme: (): { resolved: "light" } => ({ resolved: "light" }),
}));

const sheet = (isOpen: boolean): React.ReactElement => (
  <Sheet isOpen={isOpen} onClose={(): void => undefined} snapPoints={["50%"]}>
    <Text>Body</Text>
  </Sheet>
);

// Every entrance animates to its rest: 0 for the slide, 1 for the Reduce Motion fade.
const arrivals = (rest: number): number =>
  jest.mocked(withTiming).mock.calls.filter(([toValue]) => toValue === rest)
    .length;

describe("Sheet", () => {
  beforeEach(() => {
    mockIsReduced = false;
    mockLeave = undefined;
    jest.mocked(withTiming).mockClear();
  });

  it("waits for its window before it slides in", () => {
    const view = render(sheet(false));
    view.rerender(sheet(true));
    expect(mockIsWindowOpen).toBe(true);
    expect(arrivals(0)).toBe(0);
    act(() => mockShow());
    expect(arrivals(0)).toBe(1);
  });

  it("slides back at once when it reopens before its window has left", () => {
    const view = render(sheet(true));
    act(() => mockShow());
    view.rerender(sheet(false));
    view.rerender(sheet(true));
    expect(arrivals(0)).toBe(2);
  });

  it("waits again once its window has left", () => {
    const view = render(sheet(true));
    act(() => mockShow());
    view.rerender(sheet(false));
    act(() => mockLeave?.());
    expect(mockIsWindowOpen).toBe(false);
    view.rerender(sheet(true));
    expect(arrivals(0)).toBe(1);
    act(() => mockShow());
    expect(arrivals(0)).toBe(2);
  });

  it("stays away when it was closed before its window came up", () => {
    const view = render(sheet(true));
    view.rerender(sheet(false));
    act(() => mockShow());
    expect(arrivals(0)).toBe(0);
  });

  it("fades in with Reduce Motion, once its window is up", () => {
    mockIsReduced = true;
    render(sheet(true));
    expect(arrivals(1)).toBe(0);
    act(() => mockShow());
    expect(arrivals(1)).toBe(1);
  });
});
