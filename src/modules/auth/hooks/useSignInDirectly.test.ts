import { act, renderHook } from "@testing-library/react-native";
import { useOllamaPrefsStore } from "@/lib/stores/ollamaPrefs.store";
import { useSignInDirectly } from "@/modules/auth/hooks/useSignInDirectly";
import { useOllamaSignInStore } from "@/modules/auth/stores/ollamaSignIn.store";

const mockSignIn = jest.fn<Promise<boolean>, []>();
jest.mock("@/modules/auth/hooks/useSignInFromMac", () => ({
  useSignInFromMac: (): typeof mockSignIn => mockSignIn,
}));

describe("signing in without the Mac's Ollama", () => {
  beforeEach(() => {
    mockSignIn.mockReset();
    useOllamaPrefsStore.setState({ cloudBackend: "ollama" });
  });

  it("stores no choice while it waits, and takes one click at a time", async () => {
    let finish: (isSignedIn: boolean) => void = () => undefined;
    mockSignIn.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const { result } = renderHook(() => useSignInDirectly());
    act(() => result.current());
    act(() => result.current());
    expect(mockSignIn).toHaveBeenCalledTimes(1);
    expect(useOllamaSignInStore.getState().isDirect).toBe(true);
    expect(useOllamaPrefsStore.getState().cloudBackend).toBe("ollama");
    await act(async () => finish(false));
    expect(useOllamaSignInStore.getState().isDirect).toBe(false);
    act(() => result.current());
    expect(mockSignIn).toHaveBeenCalledTimes(2);
    await act(async () => finish(false));
  });
});
