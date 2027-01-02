import { act, renderHook } from "@testing-library/react-native";
import { User } from "@/gotypes";
import { pretendMac } from "@/lib/device/testMac";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import { useOllamaPrefsStore } from "@/lib/stores/ollamaPrefs.store";
import { hasCurrentAiConsent, useSettingsStore } from "@/lib/stores/settings.store";
import { useRevokeAiConsent } from "@/modules/settings/hooks/useRevokeAiConsent";

const mockSignOut = jest.fn(() => Promise.resolve());
const mockEraseOwnSignIn = jest.fn(() => Promise.resolve());
jest.mock("@/lib/contexts/DbContext", () => ({
  useDb: (): object => ({ memory: { clearAllDevice: () => Promise.resolve() }, chats: { reclaimSpace: () => Promise.resolve() } }),
}));
jest.mock("expo-image", () => ({ Image: { clearDiskCache: (): Promise<boolean> => Promise.resolve(true) } }));
jest.mock("expo-file-system", () => jest.requireActual("@/modules/chat/lib/testFileSystem"));
jest.mock("@/lib/hooks/useToast", () => ({ useToast: (): jest.Mock => jest.fn() }));
jest.mock("@/modules/chat/hooks/useDeviceStorage", () => ({
  useDeleteDeviceData: (): object => ({ clearDeviceData: () => Promise.resolve() }),
}));
jest.mock("@/modules/auth/hooks/useAuth", () => ({ useSignOut: (): object => ({ signOut: mockSignOut }) }));
jest.mock("@/modules/auth/context/AuthContext", () => ({
  useAuthContext: (): object => ({ eraseOwnSignIn: mockEraseOwnSignIn }),
}));

describe("Delete All Data on the Mac", () => {
  let restore: () => void;
  const lastAccountId = (): string | null => useOllamaPrefsStore.getState().lastAccountId;

  beforeEach(() => {
    restore = pretendMac();
    mockSignOut.mockClear();
    mockEraseOwnSignIn.mockClear();
    useSettingsStore.getState().acceptAiConsent();
    useOllamaPrefsStore.setState({ cloudBackend: "ollama", lastAccountId: "u1" });
    useOllamaStore.getState().setAccount("signedIn", new User({ id: "u1", name: "Ada" }));
  });
  afterEach(() => {
    useOllamaStore.getState().reset();
    useOllamaPrefsStore.setState({ cloudBackend: null, lastAccountId: null });
    restore();
  });

  async function revoke(): Promise<void> {
    const { result } = renderHook(() => useRevokeAiConsent());
    await act(async () => result.current.confirmRevoke());
    expect(hasCurrentAiConsent(useSettingsStore.getState())).toBe(false);
  }

  it("erases Quock's own sign-in and leaves Ollama signed in, with its account still on record", async () => {
    await revoke();
    expect(mockEraseOwnSignIn).toHaveBeenCalledTimes(1);
    expect(mockSignOut).not.toHaveBeenCalled();
    expect(lastAccountId()).toBe("u1");
  });

  it("forgets the last account when Ollama holds none", async () => {
    useOllamaStore.getState().setAccount("signedOut");
    await revoke();
    expect(lastAccountId()).toBeNull();
  });

  it("signs out of Quock's own account, and forgets it", async () => {
    useOllamaPrefsStore.setState({ cloudBackend: "direct" });
    await revoke();
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(mockEraseOwnSignIn).not.toHaveBeenCalled();
    expect(lastAccountId()).toBeNull();
  });
});
