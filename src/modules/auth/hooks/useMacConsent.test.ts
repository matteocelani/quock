import { act, renderHook } from "@testing-library/react-native";
import { Alert, type AlertButton } from "react-native";
import { pretendMac } from "@/lib/device/testMac";
import type { OllamaStatus } from "@/lib/ollama/describe";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import { useOllamaPrefsStore } from "@/lib/stores/ollamaPrefs.store";
import { hasCurrentAiConsent, useSettingsStore } from "@/lib/stores/settings.store";
import { type MacConsent, useMacConsent } from "@/modules/auth/hooks/useMacConsent";
import { needsSignIn } from "@/modules/auth/lib/macConsent";
import { answerMacConsent, askMacConsent, useMacConsentStore } from "@/modules/auth/stores/macConsent.store";
import { useOllamaSignInStore } from "@/modules/auth/stores/ollamaSignIn.store";

let mockIsAuthenticated = false;
let mockStatus: OllamaStatus = "running";
const mockSignIn = jest.fn<Promise<boolean>, []>();
jest.mock("@/modules/auth/hooks/useAuth", () => ({
  useAuth: (): object => ({ isAuthenticated: mockIsAuthenticated }),
  useSignIn: (): object => ({ signIn: mockSignIn }),
}));
jest.mock("@/lib/ollama/useOllamaConnection", () => ({
  useOllamaConnection: (): object => ({ status: mockStatus }),
}));

const hasConsent = (): boolean => hasCurrentAiConsent(useSettingsStore.getState());

describe("the Mac's consent", () => {
  let restore: () => void;
  beforeEach(() => {
    restore = pretendMac();
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    mockIsAuthenticated = false;
    mockStatus = "running";
    mockSignIn.mockReset();
    useOllamaPrefsStore.setState({ cloudBackend: "ollama" });
    useSettingsStore.getState().revokeAiConsent();
    useSettingsStore.getState().setMemoryEnabled(true);
  });
  afterEach(() => {
    restore();
    jest.restoreAllMocks();
  });

  const open = (): { current: MacConsent } => renderHook(() => useMacConsent()).result;

  it("is recorded at once for someone signed in, with the memory choice made there", async () => {
    mockIsAuthenticated = true;
    const consent = open();
    expect(consent.current.isMemoryOn).toBe(false);
    await act(async () => expect(await consent.current.agree()).toBe(true));
    expect(mockSignIn).not.toHaveBeenCalled();
    expect(hasConsent()).toBe(true);
    expect(useSettingsStore.getState().isMemoryEnabled).toBe(false);
  });

  it("is not recorded when the sign-in is given up or fails", async () => {
    const consent = open();
    mockSignIn.mockResolvedValueOnce(false);
    await act(async () => expect(await consent.current.agree()).toBe(false));
    expect(hasConsent()).toBe(false);
    expect(consent.current).toMatchObject({ isSigningIn: false, errorMessage: null });
    mockSignIn.mockRejectedValueOnce(new Error("offline"));
    await act(async () => expect(await consent.current.agree()).toBe(false));
    expect(hasConsent()).toBe(false);
    expect(consent.current.errorMessage).toMatch(/^Couldn’t sign in/);
  });

  it("is not recorded by a sign-in that ends after the sheet was closed", async () => {
    let finish: (isSignedIn: boolean) => void = () => undefined;
    mockSignIn.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const consent = open();
    let agreed: Promise<boolean> = Promise.resolve(true);
    act(() => {
      agreed = consent.current.agree();
    });
    act(() => consent.current.reset());
    await act(async () => {
      finish(true);
      expect(await agreed).toBe(false);
    });
    expect(hasConsent()).toBe(false);
  });

  it("signs in around an Ollama that is gone only when that was asked for", async () => {
    mockStatus = "notRunning";
    expect(open().current.isSignInNeeded).toBe(false);
    useOllamaSignInStore.setState({ isDirect: true });
    expect(open().current.isSignInNeeded).toBe(true);
    // The account the stopped Ollama held stays on screen, and signs nobody in directly.
    mockIsAuthenticated = true;
    expect(open().current.isSignInNeeded).toBe(true);
    useOllamaSignInStore.setState({ isDirect: false });
  });

  it("asks about a switch no Ollama can answer for before it signs in, and records nothing on a no", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    useOllamaPrefsStore.setState({ cloudBackend: "direct", isCloudOff: true, hadApp: false });
    useOllamaStore.setState({ phase: "stopped", isAppInstalled: false });
    mockStatus = "notRunning";
    mockSignIn.mockResolvedValue(true);
    const consent = open();
    const agree = async (text: string): Promise<boolean> => {
      const agreed = consent.current.agree();
      (alert.mock.calls.at(-1)?.[2] as AlertButton[]).find((button) => button.text === text)?.onPress?.();
      return agreed;
    };
    await act(async () => expect(await agree("Cancel")).toBe(false));
    expect(mockSignIn).not.toHaveBeenCalled();
    expect(hasConsent()).toBe(false);
    await act(async () => expect(await agree("Turn On Cloud")).toBe(true));
    expect(hasConsent()).toBe(true);
    useOllamaPrefsStore.setState({ isCloudOff: false });
  });

  it("refused, keeps everything on this Mac and records no consent", () => {
    const consent = open();
    act(() => consent.current.declineCloud());
    expect(hasConsent()).toBe(false);
    expect(useSettingsStore.getState().isOnDeviceOnly).toBe(true);
  });

  it("signs in through Ollama where there is one, and never around it", () => {
    const signedOut = { isSignedIn: false, backend: null } as const;
    expect(needsSignIn({ ...signedOut, ollama: "running" })).toBe(true);
    expect(needsSignIn({ ...signedOut, ollama: "notInstalled" })).toBe(true);
    expect(needsSignIn({ ...signedOut, ollama: "notRunning" })).toBe(false);
    expect(needsSignIn({ ...signedOut, ollama: "notRunning", backend: "direct" })).toBe(true);
    expect(needsSignIn({ ...signedOut, ollama: "running", isSignedIn: true })).toBe(false);
  });

  it("is asked in context only when it is missing", async () => {
    // During the first run its own page asks.
    await expect(askMacConsent()).resolves.toBe(false);
    expect(useMacConsentStore.getState().isAsking).toBe(false);
    useSettingsStore.getState().setOnDeviceOnly(true);
    const asked = askMacConsent();
    expect(useMacConsentStore.getState().isAsking).toBe(true);
    answerMacConsent(false);
    await expect(asked).resolves.toBe(false);
    useSettingsStore.getState().acceptAiConsent();
    await expect(askMacConsent()).resolves.toBe(true);
    expect(useMacConsentStore.getState().isAsking).toBe(false);
  });
});
