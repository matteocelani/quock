import { render } from "@testing-library/react-native";
import React from "react";
import { BackHandler } from "react-native";
import { Drawer } from "@/components/layout/Drawer";
import { Text } from "@/components/ui/Text";

jest.mock("react-native-worklets", () =>
  jest.requireActual("react-native-worklets/src/mock"),
);
// The library's mock lacks the two the drawer reads at render.
jest.mock("react-native-reanimated", () => ({
  ...jest.requireActual("react-native-reanimated/mock"),
  useReducedMotion: (): boolean => false,
  ReduceMotion: { Never: "never" },
}));
jest.mock("react-native-gesture-handler", () => ({
  ...jest.requireActual("react-native-gesture-handler"),
  GestureDetector: ({
    children,
  }: {
    children: React.ReactNode;
  }): React.ReactNode => children,
}));
jest.mock("@/lib/theme/ThemeContext", () => ({
  useTheme: (): { resolved: "light" } => ({ resolved: "light" }),
  useThemeColors: (): Record<string, string> =>
    new Proxy({}, { get: (): string => "#000000" }),
}));

type BackListener = () => boolean | null | undefined;

// Records the hardware-back listeners the drawer adds and removes, the way Android dispatches them: newest first.
function trackBack(): { press: () => boolean; count: () => number } {
  const listeners: BackListener[] = [];
  jest
    .spyOn(BackHandler, "addEventListener")
    .mockImplementation((_event, listener) => {
      listeners.push(listener);
      return {
        remove: (): void => {
          listeners.splice(listeners.indexOf(listener), 1);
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
