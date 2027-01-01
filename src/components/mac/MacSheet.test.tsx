import React from "react";
import { act, render, screen } from "@testing-library/react-native";
import { OverlayHost } from "@/components/layout/OverlayHost";
import { MacSheet } from "@/components/mac/MacSheet";
import { Text } from "@/components/ui/Text";
import { isMainWindowOpen, useMacWindowStore } from "@/lib/stores/macWindow.store";

jest.mock("react-native-gesture-handler", () => ({
  GestureHandlerRootView: ({ children }: { children: React.ReactNode }): React.ReactNode => children,
}));
jest.mock("@/lib/theme/ThemeContext", () => ({ useThemeColors: () => ({}), useTheme: () => ({ resolved: "light" }) }));

const TOASTS = { current: undefined, onDismiss: jest.fn(), onHold: jest.fn() };

function Window({ children }: { children: React.ReactNode }): React.ReactElement {
  return <OverlayHost toasts={TOASTS} viewport={null} isWindowOpen={useMacWindowStore(isMainWindowOpen)}>{children}</OverlayHost>;
}

it("leaves with its window, lets go of the menus, and comes back with it", () => {
  render(
    <Window>
      <MacSheet isOpen onClose={jest.fn()} width={300}>
        <Text>Finish signing in</Text>
      </MacSheet>
    </Window>,
  );
  expect(useMacWindowStore.getState().openSheets.main).toBe(1);
  act(() => useMacWindowStore.getState().setOpenWindows(["settings"]));
  expect(screen.queryByText("Finish signing in")).toBeNull();
  expect(useMacWindowStore.getState().openSheets.main).toBe(0);
  act(() => useMacWindowStore.getState().setOpenWindows(["main", "settings"]));
  expect(screen.getByText("Finish signing in")).toBeTruthy();
  expect(useMacWindowStore.getState().openSheets.main).toBe(1);
});
