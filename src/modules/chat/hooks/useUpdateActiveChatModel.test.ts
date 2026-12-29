import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";
import React from "react";
import { WindowStoresContext } from "@/lib/contexts/WindowStoresContext";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { useToastStore } from "@/lib/stores/toast.store";
import { createWindowStores } from "@/lib/stores/windowStores";
import { asChatId, type ChatId } from "@/lib/types/ids";
import { useUpdateActiveChatModel } from "@/modules/chat/hooks/useUpdateActiveChatModel";

const mockSetModel = jest.fn<(id: ChatId, model: string) => Promise<void>>();

jest.mock("@/lib/contexts/DbContext", () => ({
  useDb: (): object => ({ chats: { setModel: mockSetModel } }),
}));

const CHAT = asChatId("chat-1");

function setup(activeChatId: ChatId | null): { pin: (model: string) => void; queryClient: QueryClient } {
  const stores = createWindowStores();
  stores.shell.getState().setActiveChat(activeChatId);
  // No garbage-collection timer, so Jest can exit.
  const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  queryClient.setQueryData(queryKeys.chatModel(CHAT), "glm-5.3");
  const wrapper = ({ children }: { children: React.ReactNode }): React.ReactElement =>
    React.createElement(
      QueryClientProvider,
      { client: queryClient },
      React.createElement(WindowStoresContext.Provider, { value: stores }, children),
    );
  const { result } = renderHook(() => useUpdateActiveChatModel(), { wrapper });
  return { pin: result.current, queryClient };
}

async function flush(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("useUpdateActiveChatModel", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSetModel.mockResolvedValue(undefined);
  });

  it("pins the model to the chat on screen, showing it before the write lands", async () => {
    const { pin, queryClient } = setup(CHAT);
    act(() => pin("qwen3:4b"));
    expect(queryClient.getQueryData(queryKeys.chatModel(CHAT))).toBe("qwen3:4b");
    expect(mockSetModel).toHaveBeenCalledWith(CHAT, "qwen3:4b");
    await flush();
    expect(queryClient.getQueryData(queryKeys.chatModel(CHAT))).toBe("qwen3:4b");
  });

  it("puts the previous model back when the write fails", async () => {
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    mockSetModel.mockRejectedValue(new Error("disk"));
    const { pin, queryClient } = setup(CHAT);
    act(() => pin("qwen3:4b"));
    await flush();
    expect(queryClient.getQueryData(queryKeys.chatModel(CHAT))).toBe("glm-5.3");
    const [toast] = useToastStore.getState().items;
    expect(toast?.title).toBe("Couldn't switch to qwen3:4b.");
    if (toast !== undefined) useToastStore.getState().dismiss(toast.id);
  });

  it("names Apple Intelligence as people know it when the write fails", async () => {
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    mockSetModel.mockRejectedValue(new Error("disk"));
    const { pin } = setup(CHAT);
    act(() => pin("apple-intelligence"));
    await flush();
    const [toast] = useToastStore.getState().items;
    expect(toast?.title).toBe("Couldn't switch to Apple Intelligence.");
    if (toast !== undefined) useToastStore.getState().dismiss(toast.id);
  });

  it("does nothing with no chat on screen", () => {
    const { pin, queryClient } = setup(null);
    act(() => pin("qwen3:4b"));
    expect(mockSetModel).not.toHaveBeenCalled();
    expect(queryClient.getQueryData(queryKeys.chatModel(CHAT))).toBe("glm-5.3");
  });
});
