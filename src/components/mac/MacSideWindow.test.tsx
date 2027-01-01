import { act, render } from "@testing-library/react-native";
import React from "react";
import { View } from "react-native";
import { MacSideWindow } from "@/components/mac/MacSideWindow";
import { useMacWindowStore } from "@/lib/stores/macWindow.store";

interface Around {
  children: React.ReactNode;
}
jest.mock("react-native-gesture-handler", () => ({
  GestureHandlerRootView: ({ children }: Around): React.ReactNode => children,
}));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaProvider: ({ children }: Around): React.ReactNode => children,
}));
jest.mock("@/components/layout/OverlayHost", () => ({ OverlayHost: ({ children }: Around): React.ReactNode => children }));
jest.mock("@/components/mac/MacToasts", () => ({ MacToasts: (): null => null }));
jest.mock("@/lib/device/DeviceProvider", () => ({ DeviceProvider: ({ children }: Around): React.ReactNode => children }));
jest.mock("@/modules/auth/context/AppProviders", () => ({ AppProviders: ({ children }: Around): React.ReactNode => children }));

const page = (
  <MacSideWindow name="models">
    <View testID="page" />
  </MacSideWindow>
);
const setOpen = (...open: ("main" | "models")[]): Promise<void> =>
  act(async () => useMacWindowStore.getState().setOpenWindows(open));

describe("a window beside the main one", () => {
  afterEach(() => useMacWindowStore.setState({ openWindows: ["main"] }));

  it("shows its page before the system has said that it is open", async () => {
    const { queryByTestId } = await render(page);
    expect(queryByTestId("page") !== null).toBe(true);
  });

  it("lets go of its page when it closes, for good: the next window has a page of its own", async () => {
    const { queryByTestId } = await render(page);
    await setOpen("main", "models");
    expect(queryByTestId("page") !== null).toBe(true);
    await setOpen("main");
    expect(queryByTestId("page") === null).toBe(true);
    await setOpen("main", "models");
    expect(queryByTestId("page") === null).toBe(true);
  });
});
