import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";
import React from "react";
import { asChatId } from "@/lib/types/ids";
import { useClearAllChats } from "@/modules/chat/hooks/useClearAllChats";
import { useDeleteChat } from "@/modules/chat/hooks/useDeleteChat";
import { useDeleteDeviceData } from "@/modules/chat/hooks/useDeviceStorage";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";

const mockChats = {
  list: jest.fn().mockResolvedValue([]),
  delete: jest.fn().mockResolvedValue(undefined),
  reclaimSpace: jest.fn().mockResolvedValue(undefined),
  clearAllDevice: jest.fn().mockResolvedValue(undefined),
};
jest.mock("@/lib/contexts/DbContext", () => ({
  useDb: (): object => ({ chats: mockChats, attachments: { listFiles: jest.fn().mockResolvedValue([]) } }),
}));

const mockForgetAnswers = jest.fn();
jest.mock("@/lib/notifications/answerNotification", () => ({
  forgetAnswers: async (...args: unknown[]): Promise<void> => void mockForgetAnswers(...args),
}));

const DELETED = asChatId("chat-1");
const KEPT = asChatId("chat-2");

function wrapper({ children }: { children: React.ReactNode }): React.ReactElement {
  // No garbage-collection timer, so Jest can exit.
  const client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  return React.createElement(QueryClientProvider, { client }, children);
}

function startReplies(): [AbortController, AbortController] {
  const pair: [AbortController, AbortController] = [new AbortController(), new AbortController()];
  useStreamingStore.getState().startStream(DELETED, pair[0]);
  useStreamingStore.getState().startStream(KEPT, pair[1]);
  return pair;
}

describe("deleting chats whose reply is under way", () => {
  it("stops the deleted chat's reply and no other", async () => {
    const [deleted, kept] = startReplies();
    const { result } = renderHook(() => useDeleteChat(), { wrapper });
    await act(() => result.current.mutateAsync(DELETED));
    expect(deleted.signal.aborted).toBe(true);
    expect(kept.signal.aborted).toBe(false);
  });

  it.each([
    ["Clear My Chats", (): Promise<void> => {
      const { result } = renderHook(() => useClearAllChats(), { wrapper });
      return act(() => result.current.clearAll());
    }],
    ["Clear All Data", (): Promise<void> => {
      const { result } = renderHook(() => useDeleteDeviceData(), { wrapper });
      return act(() => result.current.clearDeviceData());
    }],
  ])("%s stops every reply", async (_name, clear) => {
    const replies = startReplies();
    await clear();
    expect(replies.every((reply) => reply.signal.aborted)).toBe(true);
  });
});

describe("the banners of deleted chats", () => {
  beforeEach(() => mockForgetAnswers.mockClear());

  it("go for the chats that went, not for one that stayed or another account's", async () => {
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    mockChats.list.mockResolvedValueOnce([{ id: DELETED }, { id: KEPT }]);
    mockChats.delete.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("disk full"));
    const { result } = renderHook(() => useClearAllChats(), { wrapper });
    await act(() => expect(result.current.clearAll()).rejects.toThrow("1 of 5"));
    expect(mockForgetAnswers.mock.calls).toEqual([[[DELETED]]]);
  });

  it("all go when every account's chats do", async () => {
    const { result } = renderHook(() => useDeleteDeviceData(), { wrapper });
    await act(() => result.current.clearDeviceData());
    expect(mockForgetAnswers.mock.calls).toEqual([[]]);
  });
});
