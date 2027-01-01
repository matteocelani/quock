import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import React from "react";
import { pretendMac } from "@/lib/device/testMac";
import { asChatId } from "@/lib/types/ids";
import { useChatComposerModes } from "@/modules/chat/hooks/useChatComposerModes";
import { useSendBlock } from "@/modules/chat/hooks/useSendBlock";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import { useOllamaPrefsStore } from "@/lib/stores/ollamaPrefs.store";
import { useSettingsStore } from "@/lib/stores/settings.store";

const CHAT = asChatId("c1");
const LOCAL = "qwen3:0.6b";
const CLOUD = "gpt-oss:20b-cloud";

const mockDb = {
  chats: {
    get: jest.fn(async () => ({ thinkEnabled: false, webSearchEnabled: true })),
    setWebSearchEnabled: jest.fn(async () => {}),
  },
  chatModes: {
    get: jest.fn(async () => ({ thinkLevel: "high", isLocalSearchOn: false })),
    setLocalSearch: jest.fn(async () => {}),
  },
};
jest.mock("@/lib/contexts/DbContext", () => ({ useDb: (): object => mockDb }));
let mockPinned: string | null = LOCAL;
let mockRemoved: string | null = null;
jest.mock("@/modules/models/hooks/useChatModel", () => ({
  useChatModel: (): object => ({ model: null, pinnedName: mockPinned, removedName: mockRemoved }),
}));
jest.mock("@/modules/models/hooks/useAvailableModels", () => ({ useAvailableModels: (): object => ({ isLoading: false }) }));
jest.mock("@/modules/auth/hooks/useAuth", () => ({ useAuth: (): object => ({ isAuthenticated: true }) }));

let client: QueryClient;
function wrapper({ children }: { children: React.ReactNode }): React.ReactElement {
  return React.createElement(QueryClientProvider, { client }, children);
}
beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
});

describe("useChatComposerModes", () => {
  beforeEach(() => jest.clearAllMocks());

  it("on the Mac starts search off for a model that runs there, and keeps the two switches apart", async () => {
    const restore = pretendMac();
    const { result, rerender } = renderHook(({ model }: { model: string }) => useChatComposerModes(CHAT, model), {
      wrapper,
      initialProps: { model: LOCAL },
    });
    await waitFor(() => expect(result.current.isLoaded).toBe(true));
    expect(result.current).toMatchObject({ webSearchEnabled: false, thinkLevel: "high" });
    act(() => result.current.setWebSearchEnabled(true));
    await waitFor(() => expect(result.current.webSearchEnabled).toBe(true));
    expect(mockDb.chatModes.setLocalSearch).toHaveBeenCalledWith(CHAT, true);
    expect(mockDb.chats.setWebSearchEnabled).not.toHaveBeenCalled();
    act(() => result.current.setWebSearchEnabled(false));
    rerender({ model: CLOUD });
    await waitFor(() => expect(result.current.webSearchEnabled).toBe(true));
    restore();
  });

  it("reads and writes nothing of the Mac's elsewhere", async () => {
    const { result } = renderHook(() => useChatComposerModes(CHAT, LOCAL), { wrapper });
    await waitFor(() => expect(result.current.isLoaded).toBe(true));
    expect(result.current).toMatchObject({ webSearchEnabled: true, thinkLevel: null });
    act(() => result.current.setWebSearchEnabled(false));
    expect(mockDb.chatModes.get).not.toHaveBeenCalled();
    expect(mockDb.chatModes.setLocalSearch).not.toHaveBeenCalled();
  });
});

describe("useSendBlock", () => {
  const reason = (): string | null => {
    const { result, unmount } = renderHook(() => useSendBlock(CHAT), { wrapper });
    const found = result.current?.reason ?? null;
    unmount();
    return found;
  };
  beforeEach(() => {
    mockRemoved = null;
    useSettingsStore.getState().acceptAiConsent();
    useOllamaPrefsStore.setState({ cloudBackend: "ollama", hasSeenOllama: true, isCloudOff: false });
    useOllamaStore.setState({ phase: "running", accountStatus: "signedIn" });
  });

  it("names what stops a local model and a cloud one apart", () => {
    const restore = pretendMac();
    useSettingsStore.getState().acceptAiConsent();
    mockPinned = LOCAL;
    expect(reason()).toBeNull();
    useOllamaStore.setState({ phase: "stopped" });
    useOllamaPrefsStore.setState({ isCloudOff: true });
    expect(reason()).toBe("ollamaNotRunning");
    useOllamaStore.setState({ phase: "running" });
    mockRemoved = LOCAL;
    expect(reason()).toBe("modelMissing");
    mockPinned = CLOUD;
    expect(reason()).toBe("cloudOff");
    restore();
  });

  it("never stops a send off the Mac", () => {
    useOllamaStore.setState({ phase: "stopped" });
    useOllamaPrefsStore.setState({ isCloudOff: true });
    mockPinned = CLOUD;
    expect(reason()).toBeNull();
  });
});
