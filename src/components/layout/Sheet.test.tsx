import { act, render } from "@testing-library/react-native";
import React from "react";
import { withTiming } from "react-native-reanimated";
import { Sheet } from "@/components/layout/Sheet";
import { Text } from "@/components/ui/Text";

let mockIsReduced = false;
let mockShow: () => void = () => undefined;
let mockIsWindowOpen = false;
let mockScrim: { value: number } | undefined;
// The timing each shared value is running, held until the test ends it.
const mockRunning = new Map<object, () => void>();
let mockStarted: (() => void) | undefined;

// The mock lacks persistent shared values and settles timings at once; here a value set again drops the timing it ran.
jest.mock("react-native-reanimated", () => ({
  ...jest.requireActual("react-native-reanimated/mock"),
  useSharedValue: <Value,>(initialValue: Value): { value: Value } => {
    const ReactRuntime = jest.requireActual<typeof React>("react");
    const current = ReactRuntime.useRef(initialValue);
    return ReactRuntime.useMemo(() => {
      const shared = {
        get value(): Value {
          return current.current;
        },
        set value(next: Value) {
          current.current = next;
          mockRunning.delete(shared);
          if (mockStarted) mockRunning.set(shared, mockStarted);
          mockStarted = undefined;
        },
      };
      return shared;
    }, []);
  },
  useReducedMotion: (): boolean => mockIsReduced,
  ReduceMotion: { Never: "never" },
  withTiming: jest.fn(
    (
      toValue: number,
      _config: unknown,
      onDone?: (isFinished: boolean) => void,
    ): number => {
      mockStarted = onDone && ((): void => onDone(true));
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
  ...jest.requireActual<object>("react-native-keyboard-controller/jest"),
  useKeyboardState: (): number => 0,
}));
jest.mock("@/components/layout/Presenter", () => ({
  Presenter: ({
    isOpen,
    onShow,
    children,
  }: {
    isOpen: boolean;
    onShow: () => void;
    children: React.ReactNode;
  }): React.ReactNode => {
    mockIsWindowOpen = isOpen;
    mockShow = onShow;
    return children;
  },
}));
jest.mock("@/components/ui/Backdrop", () => ({
  Backdrop: ({ progress }: { progress: { value: number } }): null => {
    mockScrim = progress;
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

const onRestChange = jest.fn<void, [boolean]>();
const sheet = (isOpen: boolean): React.ReactElement => (
  <Sheet
    isOpen={isOpen}
    onClose={(): void => undefined}
    onRestChange={onRestChange}
    snapPoints={["50%"]}
  >
    <Text>Body</Text>
  </Sheet>
);

// Every entrance reports its end: the slide ends at 0, the Reduce Motion fade at 1. The scrim's timing reports nothing.
const arrivals = (rest: number): number =>
  jest
    .mocked(withTiming)
    .mock.calls.filter(([toValue, , onDone]) => toValue === rest && onDone)
    .length;
const endTimings = (): void =>
  act(() => {
    const ends = [...mockRunning.values()];
    mockRunning.clear();
    ends.forEach((end) => end());
  });

describe("Sheet", () => {
  beforeEach(() => {
    mockIsReduced = false;
    mockRunning.clear();
    onRestChange.mockClear();
    jest.mocked(withTiming).mockClear();
  });

  it("waits for its window before it slides in", () => {
    const view = render(sheet(false));
    view.rerender(sheet(true));
    expect(mockIsWindowOpen).toBe(true);
    expect(arrivals(0)).toBe(0);
    expect(mockScrim?.value).toBe(0);
    act(() => mockShow());
    expect(arrivals(0)).toBe(1);
    expect(mockScrim?.value).toBe(1);
  });

  it("is at rest from the end of its entrance until its window has gone", () => {
    const view = render(sheet(true));
    act(() => mockShow());
    expect(onRestChange).not.toHaveBeenCalled();
    endTimings();
    expect(onRestChange).toHaveBeenLastCalledWith(true);
    view.rerender(sheet(false));
    expect(onRestChange).toHaveBeenCalledTimes(1);
    endTimings();
    expect(onRestChange).toHaveBeenLastCalledWith(false);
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
    endTimings();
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
    expect(mockScrim?.value).toBe(0);
  });

  it("does not take a gone window's late report for the next one's", () => {
    const view = render(sheet(true));
    const showLate = mockShow;
    view.rerender(sheet(false));
    endTimings();
    act(() => showLate());
    view.rerender(sheet(true));
    expect(arrivals(0)).toBe(0);
    act(() => mockShow());
    expect(arrivals(0)).toBe(1);
  });

  it("keeps its window when it reopens before that window came up", () => {
    const view = render(sheet(true));
    view.rerender(sheet(false));
    view.rerender(sheet(true));
    endTimings();
    expect(mockIsWindowOpen).toBe(true);
    act(() => mockShow());
    expect(arrivals(0)).toBe(1);
  });

  it("fades in with Reduce Motion, once its window is up", () => {
    mockIsReduced = true;
    render(sheet(true));
    expect(arrivals(1)).toBe(0);
    act(() => mockShow());
    expect(arrivals(1)).toBe(1);
  });
});
