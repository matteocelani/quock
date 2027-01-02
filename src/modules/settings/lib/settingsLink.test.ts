import { renderHook } from "@testing-library/react-native";
import { router } from "expo-router";
import { redirectSettingsLink, useSettingsOpenForLinks } from "@/modules/settings/lib/settingsLink";

jest.mock("expo-router", () => ({ router: { navigate: jest.fn(), dismissTo: jest.fn() } }));

const navigate = router.navigate as jest.Mock;
const dismissTo = router.dismissTo as jest.Mock;

describe("redirectSettingsLink", () => {
  beforeEach(() => jest.clearAllMocks());

  it.each([
    ["quock://settings", "/settings"],
    ["quock:///settings", "/settings"],
    ["quock://settings/memory", "/settings/memory"],
    ["quock://settings/text-actions/new?from=link", "/settings/text-actions/new?from=link"],
  ])("opens %s itself while the app runs", (path, href) => {
    expect(redirectSettingsLink({ path, initial: false })).toBeNull();
    expect(navigate).toHaveBeenCalledWith(href);
  });

  it("goes back to Settings' first page when Settings is open, rather than adding a second one", () => {
    const { rerender, unmount } = renderHook(({ isOpen }: { isOpen: boolean }) => useSettingsOpenForLinks(isOpen), {
      initialProps: { isOpen: false },
    });
    redirectSettingsLink({ path: "quock://settings", initial: false });
    expect(navigate).toHaveBeenCalledTimes(1);
    rerender({ isOpen: true });
    redirectSettingsLink({ path: "quock://settings", initial: false });
    expect(dismissTo).toHaveBeenCalledWith("/settings");
    redirectSettingsLink({ path: "quock://settings/memory", initial: false });
    expect(navigate).toHaveBeenLastCalledWith("/settings/memory");
    unmount();
    redirectSettingsLink({ path: "quock://settings", initial: false });
    expect(dismissTo).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenLastCalledWith("/settings");
  });

  it.each(["quock://login", "quock://c/12", "quock://settingsx", "quock://"])("leaves %s to the router", (path) => {
    expect(redirectSettingsLink({ path, initial: false })).toBe(path);
    expect(navigate).not.toHaveBeenCalled();
  });

  it("leaves the link that launches the app to the router", () => {
    expect(redirectSettingsLink({ path: "quock://settings", initial: true })).toBe("quock://settings");
    expect(navigate).not.toHaveBeenCalled();
  });
});
