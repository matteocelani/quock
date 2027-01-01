// A link to a page of Settings opens their window on the pane that holds it, with Quock running or started by the link.

import { act } from "@testing-library/react-native";
import { router, Slot, Stack } from "expo-router";
import { renderRouter } from "expo-router/testing-library";
import { MacSettingsLink } from "@/components/mac/MacSettingsLink";
import { useMacPrefsStore } from "@/lib/stores/macPrefs.store";

const mockOpenSettings = jest.fn();
jest.mock("@/lib/mac/macShell", () => ({ macShell: { openSettings: (): void => mockOpenSettings() } }));

const ROUTES = {
  _layout: () => <Stack />,
  "c/_layout": () => <Slot />,
  "c/index": () => null,
  "settings/_layout": MacSettingsLink,
  "settings/index": () => null,
  "settings/about": () => null,
  "settings/account": () => null,
  "settings/ai-data": () => null,
  "settings/memory": () => null,
  "settings/ollama": () => null,
  "settings/text-actions/index": () => null,
  "settings/text-actions/[action]": () => null,
};

describe.each([
  ["/settings/memory", "memory"],
  ["/settings/ollama", "ollama"],
  ["/settings/account", "ollama"],
  ["/settings/ai-data", "privacy"],
  ["/settings/text-actions", "textActions"],
  ["/settings/text-actions/deepDive", "textActions"],
  ["/settings", "general"],
  ["/settings/about", "general"],
])("%s", (address, pane) => {
  beforeEach(() => {
    mockOpenSettings.mockClear();
    useMacPrefsStore.getState().setSettingsPane("general");
  });

  it("opens its pane with Quock running", async () => {
    const screen = renderRouter(ROUTES, { initialUrl: "/c" });
    await act(async () => router.push(address as never));
    expect(useMacPrefsStore.getState().settingsPane).toBe(pane);
    expect(mockOpenSettings).toHaveBeenCalledTimes(1);
    expect(screen.getPathname()).toBe("/c");
  });

  it("opens its pane when it starts Quock", async () => {
    const screen = renderRouter(ROUTES, { initialUrl: address });
    await act(async () => undefined);
    expect(useMacPrefsStore.getState().settingsPane).toBe(pane);
    expect(mockOpenSettings).toHaveBeenCalledTimes(1);
    expect(screen.getPathname()).toBe("/c");
  });
});
