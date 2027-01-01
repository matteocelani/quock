import { QueryClient, QueryClientProvider, useIsFetching } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react-native";
import React from "react";
import { pretendMac } from "@/lib/device/testMac";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import { useSettingsStore } from "@/lib/stores/settings.store";
import { asChatId } from "@/lib/types/ids";
import type { CloudModel } from "@/modules/models/api/models";
import { useChatModel, type UseChatModelResult } from "@/modules/models/hooks/useChatModel";

const CHAT = asChatId("chat-1");

let mockCloud: CloudModel[] | undefined;
let mockInstalled: { model: string; bytes: number; capabilities: string[] }[] | undefined;
let mockPin: string | null = null;
let mockIsAuthenticated = true;

jest.mock("@/modules/models/hooks/useCloudModels", () => ({
  useCloudModels: (): object => ({ data: mockCloud, isLoading: false, isError: false }),
}));
jest.mock("@/modules/models/hooks/useOnDeviceModels", () => ({
  useListInstalledOnDeviceModels: (): object => ({ data: mockInstalled }),
}));
jest.mock("@/modules/auth/hooks/useAuth", () => ({
  useAuth: (): object => ({ isAuthenticated: mockIsAuthenticated }),
}));
const mockDb = { chats: { get: async (): Promise<object> => ({ model: mockPin }), setModel: async (): Promise<void> => {} } };
jest.mock("@/lib/contexts/DbContext", () => ({ useDb: (): object => mockDb }));

function installed(...names: string[]): void {
  mockInstalled = names.map((model) => ({ model, bytes: 1, capabilities: [] }));
}

async function chatModel(pin: string | null): Promise<UseChatModelResult> {
  mockPin = pin;
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  const wrapper = ({ children }: { children: React.ReactNode }): React.ReactElement =>
    React.createElement(QueryClientProvider, { client }, children);
  const { result, unmount } = renderHook(() => ({ isFetching: useIsFetching(), answer: useChatModel(CHAT) }), { wrapper });
  // The cache has the pin a moment before the hook has drawn it.
  await waitFor(() => {
    expect(client.getQueryData(queryKeys.chatModel(CHAT))).toBe(pin);
    expect(result.current.isFetching).toBe(0);
  });
  const { answer } = result.current;
  unmount();
  return answer;
}

// A chat with a model on this Mac must never go on in the cloud by itself, whatever is missing or goes by its name.
describe("useChatModel on the Mac", () => {
  let restore: () => void;
  beforeEach(() => {
    restore = pretendMac();
    mockCloud = [{ name: "gpt-oss:20b", isRecommended: true }, { name: "glm-5.4" }];
    mockIsAuthenticated = true;
    installed("gpt-oss:20b", "qwen3:0.6b");
    useSettingsStore.setState({ selectedModelName: null });
    useSettingsStore.getState().acceptAiConsent();
    useOllamaStore.setState({ phase: "running" });
  });
  afterEach(() => restore());

  it("tells the local model from the cloud one of the same name", async () => {
    expect((await chatModel("gpt-oss:20b")).sendModel).toMatchObject({ name: "gpt-oss:20b", isOnDevice: true });
    expect((await chatModel("gpt-oss:20b-cloud")).sendModel).toEqual({ name: "gpt-oss:20b-cloud", isRecommended: true });
    expect((await chatModel("glm-5.4:cloud")).sendModel).toEqual({ name: "glm-5.4:cloud" });
  });

  it("holds a chat back when its local model was deleted, though the cloud serves that name", async () => {
    installed("qwen3:0.6b");
    for (const name of ["gpt-oss:20b", "never-seen-here:7b", "glm-5.4"]) {
      const { sendModel, removedName } = await chatModel(name);
      expect(sendModel).toBeNull();
      expect(removedName).toBe(name);
    }
  });

  it("does not call a model removed while Ollama is stopped or still answering", async () => {
    installed();
    useOllamaStore.setState({ phase: "stopped" });
    expect(await chatModel("qwen3:0.6b")).toMatchObject({ sendModel: null, removedName: null, pinnedName: "qwen3:0.6b" });
    mockInstalled = undefined;
    useOllamaStore.setState({ phase: "running" });
    expect(await chatModel("qwen3:0.6b")).toMatchObject({ sendModel: null, removedName: null });
  });

  it("keeps a cloud chat off the local models, and off the cloud without consent", async () => {
    useSettingsStore.getState().revokeAiConsent();
    expect((await chatModel("glm-5.4:cloud")).sendModel).toBeNull();
    expect((await chatModel(null)).sendModel?.name).toBe("gpt-oss:20b");
  });

  it("starts a new chat on the newest installed model, and waits for the list", async () => {
    expect((await chatModel(null)).sendModel).toMatchObject({ name: "gpt-oss:20b", isOnDevice: true });
    mockInstalled = undefined;
    expect((await chatModel(null)).sendModel).toBeNull();
    installed();
    expect((await chatModel(null)).sendModel?.name).toBe("gpt-oss:20b-cloud");
  });

  it("never replaces a chosen default that is out of reach", async () => {
    useSettingsStore.setState({ selectedModelName: "glm-5.4:cloud" });
    mockIsAuthenticated = false;
    expect((await chatModel(null)).sendModel).toBeNull();
    useSettingsStore.setState({ selectedModelName: "deleted:7b" });
    expect((await chatModel(null)).sendModel).toBeNull();
  });

  it("still names a chosen default it cannot list, and never sends to it", async () => {
    useSettingsStore.setState({ selectedModelName: "qwen3:0.6b" });
    installed();
    mockCloud = undefined;
    useOllamaStore.setState({ phase: "stopped" });
    expect(await chatModel(null)).toMatchObject({ sendModel: null, removedName: null, pinnedName: "qwen3:0.6b" });
    useOllamaStore.setState({ phase: "running" });
    expect(await chatModel(null)).toMatchObject({ sendModel: null, removedName: "qwen3:0.6b" });
  });

  it("makes the model chosen in place of a deleted default the new default, and no other choice", async () => {
    useSettingsStore.setState({ selectedModelName: "deleted:7b" });
    const pick = { name: "qwen3:0.6b", isOnDevice: true } as const;
    (await chatModel("gpt-oss:20b")).setForCurrentChat(pick);
    expect(useSettingsStore.getState().selectedModelName).toBe("deleted:7b");
    (await chatModel(null)).setForCurrentChat(pick);
    expect(useSettingsStore.getState().selectedModelName).toBe("qwen3:0.6b");
  });
});
