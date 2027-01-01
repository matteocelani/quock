import { act, renderHook } from "@testing-library/react-native";
import { Alert, type AlertButton } from "react-native";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import { useOllamaPrefsStore } from "@/lib/stores/ollamaPrefs.store";
import { useSettingsStore } from "@/lib/stores/settings.store";
import { useSignInFromMac } from "@/modules/auth/hooks/useSignInFromMac";
import { turnCloudOn } from "@/modules/auth/lib/cloudSwitch";
import { useOllamaSignInStore } from "@/modules/auth/stores/ollamaSignIn.store";

const mockSignIn = jest.fn<Promise<boolean>, []>();
jest.mock("@/modules/auth/hooks/useAuth", () => ({ useSignIn: (): object => ({ signIn: mockSignIn }) }));

describe("signing in past the switch of an Ollama that cannot be asked", () => {
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);

  beforeEach(() => {
    alert.mockClear();
    mockSignIn.mockReset();
    mockSignIn.mockImplementation(async () => useOllamaSignInStore.getState().isTurningCloudOn);
    useSettingsStore.getState().acceptAiConsent();
    useOllamaStore.setState({ phase: "stopped", isAppInstalled: false });
    useOllamaPrefsStore.setState({ cloudBackend: null, isCloudOff: true, hadApp: false });
  });

  async function signIn(answer: string | null): Promise<boolean | undefined> {
    const { result } = await renderHook(() => useSignInFromMac());
    let isSignedIn: boolean | undefined;
    await act(async () => {
      const done = result.current().then((value) => (isSignedIn = value));
      if (answer !== null) (alert.mock.calls[0]?.[2] as AlertButton[]).find((button) => button.text === answer)?.onPress?.();
      await done;
    });
    return isSignedIn;
  }

  it("asks first, and goes on only with Turn On Cloud", async () => {
    await expect(signIn("Cancel")).resolves.toBe(false);
    expect(alert.mock.calls[0]?.[0]).toBe("Turn Cloud On in Quock?");
    expect(mockSignIn).not.toHaveBeenCalled();
    alert.mockClear();
    await expect(signIn("Turn On Cloud")).resolves.toBe(true);
    expect(useOllamaSignInStore.getState().isTurningCloudOn).toBe(false);
  });

  it("asks nothing when the app was there and is gone, or when Ollama signs in itself", async () => {
    useOllamaPrefsStore.setState({ hadApp: true });
    await expect(signIn(null)).resolves.toBe(false);
    useOllamaPrefsStore.setState({ hadApp: false, cloudBackend: "ollama" });
    await expect(signIn(null)).resolves.toBe(false);
    expect(alert).not.toHaveBeenCalled();
    expect(mockSignIn).toHaveBeenCalledTimes(2);
  });

  it("asks someone signed in already, and lets go of the switch only on a yes", async () => {
    const answer = (text: string): void =>
      (alert.mock.calls.at(-1)?.[2] as AlertButton[]).find((button) => button.text === text)?.onPress?.();
    const isOff = (): boolean => useOllamaPrefsStore.getState().isCloudOff;
    let asked = turnCloudOn();
    answer("Cancel");
    await asked;
    expect(isOff()).toBe(true);
    asked = turnCloudOn();
    // Ollama came back while the alert was open: its own switch counts.
    useOllamaStore.setState({ phase: "running" });
    answer("Turn On Cloud");
    await asked;
    expect(isOff()).toBe(true);
    useOllamaStore.setState({ phase: "stopped" });
    asked = turnCloudOn();
    answer("Turn On Cloud");
    await asked;
    expect(isOff()).toBe(false);
    expect(mockSignIn).not.toHaveBeenCalled();
  });
});
