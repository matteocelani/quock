import { act, render } from "@testing-library/react-native";
import React from "react";
import { BackHandler } from "react-native";
import { type PanGesture } from "react-native-gesture-handler";
import { withSpring, withTiming } from "react-native-reanimated";
import { Drawer } from "@/components/layout/Drawer";
import { Text } from "@/components/ui/Text";

const TEST_FLING_VELOCITY = 1000;
let mockPan: PanGesture | null = null;

type SpringCompletion = (isFinished?: boolean) => void;
type NumberSpring = (
  toValue: number,
  config: unknown,
  completion?: SpringCompletion,
) => number;

jest.mock("react-native-worklets", () =>
  jest.requireActual("react-native-worklets/src/mock"),
);
// The mock lacks persistent shared values and reduced motion; animation spies control completion and assert call order.
jest.mock("react-native-reanimated", () => ({
  ...jest.requireActual("react-native-reanimated/mock"),
  useSharedValue: <Value,>(initialValue: Value): { value: Value } => {
    const ReactRuntime = jest.requireActual<typeof React>("react");
    const current = ReactRuntime.useRef(initialValue);
    return ReactRuntime.useMemo(
      () => ({
        get value(): Value {
          return current.current;
        },
        set value(nextValue: Value) {
          current.current = nextValue;
        },
      }),
      [current],
    );
  },
  useReducedMotion: (): boolean => false,
  ReduceMotion: { Never: "never" },
  withSpring: jest.fn(
    (
      toValue: number,
      _config: unknown,
      completion?: SpringCompletion,
    ): number => {
      completion?.(true);
      return toValue;
    },
  ),
  withTiming: jest.fn((toValue: number): number => toValue),
}));
jest.mock("react-native-gesture-handler", () => ({
  ...jest.requireActual("react-native-gesture-handler"),
  GestureDetector: ({
    children,
    gesture,
  }: {
    children: React.ReactNode;
    gesture: PanGesture;
  }): React.ReactNode => {
    mockPan = gesture;
    return children;
  },
}));
jest.mock("@/lib/theme/ThemeContext", () => ({
  useTheme: (): { resolved: "light" } => ({ resolved: "light" }),
  useThemeColors: (): Record<string, string> =>
    new Proxy({}, { get: (): string => "#000000" }),
}));

type BackListener = () => boolean | null | undefined;
type PanBeginEvent = Parameters<
  NonNullable<PanGesture["handlers"]["onBegin"]>
>[0];
type PanEndEvent = Parameters<NonNullable<PanGesture["handlers"]["onEnd"]>>[0];

// Records the hardware-back listeners the drawer adds and removes, the way Android dispatches them: newest first.
function trackBack(): { press: () => boolean; count: () => number } {
  let listeners: BackListener[] = [];
  jest
    .spyOn(BackHandler, "addEventListener")
    .mockImplementation((_event, listener) => {
      listeners = [...listeners, listener];
      return {
        remove: (): void => {
          listeners = listeners.filter((added) => added !== listener);
        },
      };
    });
  return {
    press: (): boolean =>
      [...listeners].reverse().some((listener) => listener() === true),
    count: (): number => listeners.length,
  };
}

function renderDrawer(props: {
  isOpen: boolean;
  isPinned?: boolean;
  onOpenChange: (isOpen: boolean) => void;
}): ReturnType<typeof render> {
  return render(
    <Drawer {...props} width={300} panel={<Text>Chats</Text>}>
      <Text>Page</Text>
    </Drawer>,
  );
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe("Drawer gesture settling", () => {
  it("updates state before a synchronous spring completion resyncs", () => {
    const onOpenChange = jest.fn();
    renderDrawer({ isOpen: false, onOpenChange });
    const timing = jest.mocked(withTiming);
    timing.mockClear();
    const pan = mockPan;
    if (pan === null) throw new Error("Drawer pan was not rendered");

    act(() => {
      pan.handlers.onEnd?.(
        { velocityX: TEST_FLING_VELOCITY } as PanEndEvent,
        true,
      );
    });

    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(timing).toHaveBeenCalled();
    expect(onOpenChange.mock.invocationCallOrder[0]).toBeLessThan(
      timing.mock.invocationCallOrder[0] ?? 0,
    );
  });

  it("animates a later opening after an interrupted gesture target", () => {
    const onOpenChange = jest.fn();
    const view = renderDrawer({ isOpen: false, onOpenChange });
    const timing = jest.mocked(withTiming);
    timing.mockClear();
    const spring = withSpring as unknown as jest.MockedFunction<NumberSpring>;
    let completions: SpringCompletion[] = [];
    const capture: NumberSpring = (toValue, _config, completion) => {
      if (completion) completions = [...completions, completion];
      return toValue;
    };
    spring.mockImplementationOnce(capture).mockImplementationOnce(capture);
    const pan = mockPan;
    if (pan === null) throw new Error("Drawer pan was not rendered");

    act(() => {
      pan.handlers.onEnd?.(
        { velocityX: TEST_FLING_VELOCITY } as PanEndEvent,
        true,
      );
    });
    expect(completions).toHaveLength(1);
    act(() => {
      pan.handlers.onBegin?.({} as PanBeginEvent);
      completions[0]?.(false);
      pan.handlers.onEnd?.(
        { velocityX: -TEST_FLING_VELOCITY } as PanEndEvent,
        true,
      );
    });
    expect(completions).toHaveLength(2);
    act(() => {
      completions[1]?.(true);
    });
    timing.mockClear();

    view.rerender(
      <Drawer
        isOpen
        onOpenChange={onOpenChange}
        width={300}
        panel={<Text>Chats</Text>}
      >
        <Text>Page</Text>
      </Drawer>,
    );

    expect(timing).toHaveBeenCalledTimes(1);
    expect(timing.mock.calls[0]?.[0]).toBe(1);
  });
});

describe("Drawer hardware back", () => {
  it("closes an open drawer and consumes the press", () => {
    const back = trackBack();
    const onOpenChange = jest.fn();
    renderDrawer({ isOpen: true, onOpenChange });
    expect(back.press()).toBe(true);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("leaves back to the route while the drawer is closed", () => {
    const back = trackBack();
    const onOpenChange = jest.fn();
    renderDrawer({ isOpen: false, onOpenChange });
    expect(back.press()).toBe(false);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("leaves back to the route when the sidebar is pinned beside the content", () => {
    const back = trackBack();
    const onOpenChange = jest.fn();
    renderDrawer({ isOpen: true, isPinned: true, onOpenChange });
    expect(back.press()).toBe(false);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("stops listening once the drawer closes", () => {
    const back = trackBack();
    const onOpenChange = jest.fn();
    const view = renderDrawer({ isOpen: true, onOpenChange });
    expect(back.count()).toBe(1);
    view.rerender(
      <Drawer
        isOpen={false}
        onOpenChange={onOpenChange}
        width={300}
        panel={<Text>Chats</Text>}
      >
        <Text>Page</Text>
      </Drawer>,
    );
    expect(back.count()).toBe(0);
  });
});
