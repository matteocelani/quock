// "Turn On Cloud…" asks in the window the person is in, or in the main one, brought up for it.

import { renderHook } from "@testing-library/react-native";
import { useMacModelMenu } from "@/components/mac/useMacModelMenu";
import { macShell } from "@/lib/mac/macShell";
import { useMacWindowStore, type AppWindow } from "@/lib/stores/macWindow.store";

const mockTurnCloudOn = jest.fn(async (_window?: AppWindow): Promise<void> => undefined);
jest.mock("@/modules/auth/lib/cloudSwitch", () => ({
  turnCloudOn: (window?: AppWindow): Promise<void> => mockTurnCloudOn(window),
}));
jest.mock("@/components/mac/onboarding/MacAccountQuestions", () => ({ askAboutOtherAccount: jest.fn() }));
jest.mock("@/components/mac/useOpenSystemSettings", () => ({ useOpenSystemSettings: (): jest.Mock => jest.fn() }));
jest.mock("@/lib/ollama/useOllamaConnection", () => ({
  useOllamaConnection: (): object => ({ status: "stopped", canOpen: false }),
}));
jest.mock("@/modules/auth/hooks/useCloudHold", () => ({ useCloudHold: (): string => "switchUnanswered" }));
jest.mock("@/modules/auth/hooks/useSignInFromMac", () => ({ useSignInFromMac: (): jest.Mock => jest.fn() }));
jest.mock("@/modules/models/hooks/useAppleIntelligence", () => ({ useAppleIntelligence: (): string => "unavailable" }));
jest.mock("@/modules/models/hooks/useAvailableModels", () => ({
  useAvailableModels: (): object => ({ data: [], isError: false }),
  findAvailableModel: (): null => null,
}));
jest.mock("@/modules/models/hooks/useOllamaModels", () => ({
  useListLoadedModels: (): object => ({ data: [] }),
  useListOllamaModels: (): object => ({ data: [] }),
}));

describe("Turn On Cloud… in the model menu", () => {
  const openMain = jest.spyOn(macShell, "openMain").mockImplementation(() => undefined);

  beforeEach(() => {
    openMain.mockClear();
    mockTurnCloudOn.mockClear();
  });
  afterEach(() => useMacWindowStore.setState({ frontWindow: "main", openWindows: ["main"] }));

  async function press(frontWindow: AppWindow | "none", openWindows: AppWindow[]): Promise<void> {
    useMacWindowStore.setState({ frontWindow, openWindows });
    const { result } = await renderHook(() =>
      useMacModelMenu({ selectedName: null, onSelect: jest.fn(), isManageShown: false }),
    );
    expect(JSON.stringify(result.current.items)).toContain("modelAction:turnCloudOn");
    result.current.onItemPress("modelAction:turnCloudOn");
  }

  it.each([
    ["minimised and still in front", "main", ["main"]],
    ["minimised, with nothing in front", "none", ["main"]],
    ["closed, with Models minimised", "none", ["models"]],
  ] as const)("brings the main window up when it is %s", async (_case, frontWindow, openWindows) => {
    await press(frontWindow, [...openWindows]);
    expect(openMain).toHaveBeenCalledTimes(1);
    expect(mockTurnCloudOn).toHaveBeenCalledWith("main");
  });

  it.each(["models", "settings"] as const)("stays in %s while that is in front", async (frontWindow) => {
    await press(frontWindow, ["main", frontWindow]);
    expect(openMain).not.toHaveBeenCalled();
    expect(mockTurnCloudOn).toHaveBeenCalledWith(undefined);
  });
});
