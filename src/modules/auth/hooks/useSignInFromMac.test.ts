import { act, renderHook } from "@testing-library/react-native";
import { Alert, type AlertButton } from "react-native";
import { MAC_WINDOW_OPEN_TIMEOUT_MS } from "@/lib/constants/magic-numbers";
import { macShell } from "@/lib/mac/macShell";
import { useMacWindowStore } from "@/lib/stores/macWindow.store";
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
    useOllamaPrefsStore.setState({ cloudBackend: null, isCloudOff: true });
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

  it("takes a window closed over the question for a no, and can be asked again", async () => {
    const { result } = await renderHook(() => useSignInFromMac());
    const done = result.current();
    act(() => useMacWindowStore.getState().setOpenWindows([]));
    await expect(done).resolves.toBe(false);
    expect(mockSignIn).not.toHaveBeenCalled();
    act(() => useMacWindowStore.getState().setOpenWindows(["main"]));
    alert.mockClear();
    await expect(signIn("Turn On Cloud")).resolves.toBe(true);
  });

  it("asks when the sign-in goes around the Ollama that was chosen, and not when that one signs in itself", async () => {
    useOllamaPrefsStore.setState({ cloudBackend: "ollama" });
    await expect(signIn(null)).resolves.toBe(false);
    expect(alert).not.toHaveBeenCalled();
    expect(mockSignIn).toHaveBeenCalledTimes(1);
    useOllamaSignInStore.setState({ isDirect: true });
    await expect(signIn("Cancel")).resolves.toBe(false);
    expect(alert).toHaveBeenCalledTimes(1);
    expect(mockSignIn).toHaveBeenCalledTimes(1);
    useOllamaSignInStore.setState({ isDirect: false });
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

describe("with Settings in front", () => {
  const alert = jest.spyOn(macShell, "alert");

  beforeEach(() => {
    alert.mockReset();
    alert.mockImplementation(() => new Promise(() => undefined));
    mockSignIn.mockReset();
    useSettingsStore.getState().acceptAiConsent();
    useOllamaStore.setState({ phase: "stopped", isAppInstalled: false });
    useOllamaPrefsStore.setState({ cloudBackend: null, isCloudOff: false });
  });
  afterEach(() => {
    jest.useRealTimers();
    useMacWindowStore.setState({ frontWindow: "main", openWindows: ["main"] });
  });

  it.each([
    ["the main window, where it was asked", ["main", "settings"], "main"],
    ["Settings once the main window is closed", ["settings"], "settings"],
  ] as const)("tells of a failure in %s", async (_case, openWindows, shownIn) => {
    jest.spyOn(console, "warn").mockImplementationOnce(() => undefined);
    useMacWindowStore.setState({ frontWindow: "settings", openWindows: [...openWindows] });
    mockSignIn.mockRejectedValue(new Error("offline"));
    const { result } = await renderHook(() => useSignInFromMac());
    await expect(result.current()).resolves.toBe(false);
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0]?.[0].title).toBe("Sign In");
    expect(alert.mock.calls[0]?.[1]).toBe(shownIn);
  });

  it("gives up the question when the main window does not open", async () => {
    useOllamaPrefsStore.setState({ isCloudOff: true });
    useMacWindowStore.setState({ frontWindow: "settings", openWindows: ["settings"] });
    const { result } = await renderHook(() => useSignInFromMac());
    jest.useFakeTimers();
    const done = result.current();
    jest.advanceTimersByTime(MAC_WINDOW_OPEN_TIMEOUT_MS);
    await expect(done).resolves.toBe(false);
    expect(alert).not.toHaveBeenCalled();
    expect(mockSignIn).not.toHaveBeenCalled();
  });
});
