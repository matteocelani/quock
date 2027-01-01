import { act, fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import type { FoundFacts } from "@/components/mac/onboarding/findings";
import { MacFirstRun } from "@/components/mac/onboarding/MacFirstRun";
import { pretendMac } from "@/lib/device/testMac";
import { macShell } from "@/lib/mac/macShell";
import { useSettingsStore } from "@/lib/stores/settings.store";
import { CONSENT_STEP, SETUP_STEP } from "@/modules/auth/lib/authRoute";
import { useMacModelsStore } from "@/modules/models/stores/macModels.store";

const mockRouter = { dismissTo: jest.fn<void, [unknown]>(), setParams: jest.fn<void, [unknown]>() };
const mockSignIn = jest.fn<Promise<boolean>, []>();
let mockStep: string | undefined;
let mockFacts: FoundFacts;
let mockArrival: { name: string } | null;

jest.mock("lucide-react-native/icons/brain", () => (): null => null);
jest.mock("lucide-react-native/icons/check", () => (): null => null);
jest.mock("lucide-react-native/icons/cloud", () => (): null => null);
jest.mock("lucide-react-native/icons/laptop", () => (): null => null);
jest.mock("lucide-react-native/icons/sparkles", () => (): null => null);
jest.mock("@/assets/icons/Quock.svg", () => (): null => null);
jest.mock("expo-router", () => ({
  useRouter: (): object => mockRouter,
  useLocalSearchParams: (): object => ({ step: mockStep }),
}));
jest.mock("@/components/mac/onboarding/useFoundFacts", () => ({ useFoundFacts: (): FoundFacts => mockFacts }));
jest.mock("@/components/mac/onboarding/MacSignInSheet", () => ({
  MacSignInSheet: (): null => null,
  useIsSignInWaiting: (): boolean => false,
}));
jest.mock("@/modules/models/hooks/useArrivalModel", () => ({ useArrivalModel: (): object | null => mockArrival }));
jest.mock("@/modules/models/hooks/useSelectedModel", () => ({ useSelectedModel: (): object => ({ model: null }) }));
jest.mock("@/modules/models/hooks/useOllamaModels", () => ({ useRefreshModelsOnReturn: (): void => undefined }));
jest.mock("@/modules/auth/hooks/useAuth", () => ({
  useAuth: (): object => ({ isAuthenticated: true }),
  useSignIn: (): object => ({ signIn: mockSignIn }),
}));
jest.mock("@/lib/theme/ThemeContext", () => ({
  useTheme: (): object => ({ resolved: "light" }),
  useThemeColors: (): object => ({ signature: "#7FDBDA" }),
}));
jest.mock("@/lib/hooks/useToast", () => ({ useToast: (): jest.Mock => jest.fn() }));

const LOCAL: FoundFacts = {
  ollama: "running",
  canOpen: true,
  modelCount: 1,
  isCloudOff: false,
  canSignInDirectly: false,
  account: "signedIn",
  accountLabel: "alex@example.com",
  isCloudThroughOllama: true,
  apple: "notEligible",
};

describe("the Mac's first run", () => {
  let restore: () => void;
  beforeEach(() => {
    restore = pretendMac();
    jest.clearAllMocks();
    useMacModelsStore.getState().closeDownload("main");
    mockStep = undefined;
    mockFacts = LOCAL;
    mockArrival = { name: "qwen3:4b" };
    useSettingsStore.getState().revokeAiConsent();
    useSettingsStore.getState().setSelectedModelName(null);
  });
  afterEach(() => restore());

  const press = async (testID: string): Promise<void> => {
    await act(async () => void fireEvent.press(screen.getByTestId(testID)));
  };

  it("goes from what was found to the consent", async () => {
    render(<MacFirstRun />);
    await press("mac-first-run-continue");
    expect(mockRouter.setParams).toHaveBeenCalledWith({ step: CONSENT_STEP });
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
  });

  it("has the one window: Models closes under it", () => {
    const closeModels = jest.spyOn(macShell, "closeModels");
    render(<MacFirstRun />);
    expect(closeModels).toHaveBeenCalledTimes(1);
    closeModels.mockRestore();
  });

  it("makes the cloud sign-in the one way on when nothing here can answer", () => {
    mockFacts = { ...LOCAL, ollama: "notInstalled", account: "signedOut" };
    render(<MacFirstRun />);
    expect(screen.getByText("Sign In to Ollama Cloud…")).toBeTruthy();
    expect(screen.queryByText("Continue")).toBeNull();
  });

  it("opens the first chat on the local model when everything stays on this Mac", async () => {
    mockStep = CONSENT_STEP;
    render(<MacFirstRun />);
    await press("mac-consent-refuse");
    expect(useSettingsStore.getState()).toMatchObject({
      isOnDeviceOnly: true,
      aiConsentAcceptedAt: null,
      selectedModelName: "qwen3:4b",
    });
    expect(mockRouter.dismissTo).toHaveBeenCalledWith("/c");
  });

  it("opens the download sheet over the first chat when Ollama has no models", async () => {
    mockStep = CONSENT_STEP;
    mockFacts = { ...LOCAL, modelCount: 0 };
    mockArrival = null;
    render(<MacFirstRun />);
    await press("mac-consent-refuse");
    expect(mockRouter.dismissTo).toHaveBeenCalledWith("/c");
    expect(useMacModelsStore.getState().downloads.main.isOpen).toBe(true);
  });

  it("leaves the move to the route guard once agreed to", async () => {
    mockStep = CONSENT_STEP;
    render(<MacFirstRun />);
    await press("mac-consent-agree");
    expect(useSettingsStore.getState().aiConsentAcceptedAt).not.toBeNull();
    expect(useSettingsStore.getState().selectedModelName).toBe("qwen3:4b");
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    expect(useMacModelsStore.getState().downloads.main.isOpen).toBe(false);
  });

  it("offers a model after the cloud was agreed to as well", async () => {
    mockStep = CONSENT_STEP;
    mockFacts = { ...LOCAL, modelCount: 0, apple: "available" };
    render(<MacFirstRun />);
    await press("mac-consent-agree");
    expect(useMacModelsStore.getState().downloads.main.isOpen).toBe(true);
  });

  it("does not ask for the consent again when it was only opened from a chat", async () => {
    useSettingsStore.getState().acceptAiConsent();
    mockStep = SETUP_STEP;
    render(<MacFirstRun />);
    await press("mac-first-run-continue");
    expect(mockRouter.dismissTo).toHaveBeenCalledWith("/c");
  });

  it("signs in when nothing here can answer and the consent is already given, and leaves only if that worked", async () => {
    useSettingsStore.getState().acceptAiConsent();
    mockFacts = { ...LOCAL, ollama: "notInstalled", account: "signedOut" };
    mockSignIn.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    render(<MacFirstRun />);
    await press("mac-first-run-continue");
    expect(mockSignIn).toHaveBeenCalledTimes(1);
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    await press("mac-first-run-continue");
    expect(mockRouter.dismissTo).toHaveBeenCalledWith("/c");
  });
});
