import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react-native";
import React from "react";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { useLocalModelNamesStore } from "@/lib/stores/localModelNames.store";
import { useSettingsStore } from "@/lib/stores/settings.store";
import { asChatId } from "@/lib/types/ids";
import type { CloudModel } from "@/modules/models/api/models";
import {
  useChatModel,
  type UseChatModelResult,
} from "@/modules/models/hooks/useChatModel";

const CHAT = asChatId("chat-1");
const CLOUD: CloudModel[] = [
  { name: "glm-5.2", isRecommended: true },
  { name: "gpt-oss:20b" },
];

let mockCloud: CloudModel[] | undefined;
let mockInstalled:
  | { model: string; bytes: number; capabilities: string[] }[]
  | undefined;
let mockPin: string | null = null;
let mockIsAuthenticated = true;

jest.mock("@/modules/models/hooks/useCloudModels", () => ({
  useCloudModels: (): object => ({
    data: mockCloud,
    isLoading: false,
    isError: false,
  }),
}));
jest.mock("@/modules/models/hooks/useOnDeviceModels", () => ({
  useListInstalledOnDeviceModels: (): object => ({ data: mockInstalled }),
}));
jest.mock("@/modules/auth/hooks/useAuth", () => ({
  useAuth: (): object => ({ isAuthenticated: mockIsAuthenticated }),
}));
const mockDb = {
  chats: { get: async (): Promise<object> => ({ model: mockPin }) },
};
jest.mock("@/lib/contexts/DbContext", () => ({ useDb: (): object => mockDb }));

function installed(...names: string[]): void {
  mockInstalled = names.map((model) => ({ model, bytes: 1, capabilities: [] }));
  useLocalModelNamesStore.getState().remember(names);
}

async function chatModel(pin: string | null): Promise<UseChatModelResult> {
  mockPin = pin;
  const client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity } },
  });
  const wrapper = ({
    children,
  }: {
    children: React.ReactNode;
  }): React.ReactElement =>
    React.createElement(QueryClientProvider, { client }, children);
  const { result, unmount } = renderHook(() => useChatModel(CHAT), { wrapper });
  await waitFor(() =>
    expect(client.getQueryData(queryKeys.chatModel(CHAT))).toBe(pin),
  );
  const answer = result.current;
  unmount();
  return answer;
}

describe("useChatModel", () => {
  beforeEach(() => {
    mockCloud = CLOUD;
    mockInstalled = undefined;
    mockIsAuthenticated = true;
    useLocalModelNamesStore.setState({ names: [] });
    useSettingsStore.setState({ selectedModelName: null });
  });

  it("offers a send no model until the chat's pin is read", async () => {
    mockPin = "glm-5.2";
    const client = new QueryClient({
      defaultOptions: { queries: { gcTime: Infinity } },
    });
    const { result } = renderHook(() => useChatModel(CHAT), {
      wrapper: ({ children }: { children: React.ReactNode }) =>
        React.createElement(QueryClientProvider, { client }, children),
    });
    expect(result.current.model?.name).toBe("glm-5.2");
    expect(result.current.sendModel).toBeNull();
    await waitFor(() => expect(result.current.sendModel?.name).toBe("glm-5.2"));
  });

  it("holds a local pin back while only the cloud list has loaded", async () => {
    useLocalModelNamesStore.setState({ names: ["qwen3.5:0.8b"] });
    expect((await chatModel("qwen3.5:0.8b")).model).toBeNull();
  });

  it("names the removed local model instead of falling to the cloud default", async () => {
    installed("qwen3.5:0.8b");
    mockInstalled = [];
    const { model, removedName } = await chatModel("qwen3.5:0.8b");
    expect(model).toBeNull();
    expect(removedName).toBe("qwen3.5:0.8b");
  });

  it("tells a local pick from a cloud pick of the same name", async () => {
    installed("gpt-oss:20b");
    expect((await chatModel("gpt-oss:20b")).model?.isOnDevice).toBe(true);
    const cloud = (await chatModel("gpt-oss:20b-cloud")).model;
    expect(cloud).toEqual({ name: "gpt-oss:20b-cloud" });
  });

  it("holds a removed local pin back even when the cloud serves the same name", async () => {
    installed("gpt-oss:20b");
    mockInstalled = [];
    const { model, removedName } = await chatModel("gpt-oss:20b");
    expect(model).toBeNull();
    expect(removedName).toBe("gpt-oss:20b");
  });

  it("never swaps a cloud pick for the local model of the same name", async () => {
    installed("gpt-oss:20b");
    mockCloud = undefined;
    expect((await chatModel("gpt-oss:20b-cloud")).model).toBeNull();
  });

  it("resolves a genuine cloud pin, whichever way it was spelled", async () => {
    installed("qwen3.5:0.8b");
    expect((await chatModel("gpt-oss:20b")).model).toEqual({
      name: "gpt-oss:20b",
    });
    expect((await chatModel("glm-5.2:cloud")).model?.name).toBe("glm-5.2");
  });

  it("asks for a model in a new chat once the local default is gone", async () => {
    installed("qwen3.5:0.8b");
    useSettingsStore.setState({ selectedModelName: "qwen3.5:0.8b" });
    expect((await chatModel(null)).model?.isOnDevice).toBe(true);
    mockInstalled = [];
    expect((await chatModel(null)).model).toBeNull();
    useSettingsStore.setState({ selectedModelName: "retired-cloud-model" });
    expect((await chatModel(null)).model?.name).toBe("glm-5.2");
  });

  // The cloud list stays in the cache after a sign-out, as mockCloud does here.
  describe("signed out in the same session", () => {
    beforeEach(() => {
      mockIsAuthenticated = false;
    });

    it.each([
      ["no stored default", null, null],
      ["a stored cloud default", null, "glm-5.2"],
      ["a chat pinned to a cloud model", "glm-5.2", null],
      ["a chat pinned to the cloud twin", "gpt-oss:20b-cloud", null],
    ])("offers no cloud model with %s", async (_case, pin, stored) => {
      useSettingsStore.setState({ selectedModelName: stored });
      const { model, sendModel, removedName } = await chatModel(pin);
      expect(model).toBeNull();
      expect(sendModel).toBeNull();
      expect(removedName).toBeNull();
    });

    it("gives a new chat the local model, and leaves a cloud chat without one", async () => {
      installed("qwen3.5:0.8b");
      useSettingsStore.setState({ selectedModelName: "glm-5.2" });
      expect((await chatModel(null)).sendModel?.name).toBe("qwen3.5:0.8b");
      expect((await chatModel("glm-5.2")).sendModel).toBeNull();
    });
  });
});
