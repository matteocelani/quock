import { router } from "expo-router";
import { redirectSettingsLink } from "@/modules/settings/lib/settingsLink";

jest.mock("expo-router", () => ({ router: { navigate: jest.fn() } }));

const navigate = router.navigate as jest.Mock;

describe("redirectSettingsLink", () => {
  beforeEach(() => navigate.mockClear());

  it.each([
    ["quock://settings", "/settings"],
    ["quock:///settings", "/settings"],
    ["quock://settings/memory", "/settings/memory"],
    ["quock://settings/text-actions/new?from=link", "/settings/text-actions/new?from=link"],
  ])("opens %s itself while the app runs", (path, href) => {
    expect(redirectSettingsLink({ path, initial: false })).toBeNull();
    expect(navigate).toHaveBeenCalledWith(href);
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
