import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";
import React from "react";
import { WindowStoresContext } from "@/lib/contexts/WindowStoresContext";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { createWindowStores } from "@/lib/stores/windowStores";
import { asChatId, type ChatId } from "@/lib/types/ids";
import { useUpdateReplyUnread } from "@/modules/chat/hooks/useUpdateReplyUnread";

const mockSetUnread = jest.fn<(id: ChatId, isUnread: boolean) => Promise<void>>();

jest.mock("@/lib/contexts/DbContext", () => ({
  useDb: (): object => ({ chats: { setUnread: mockSetUnread } }),
}));

const OPEN = asChatId("chat-open");
const OTHER = asChatId("chat-other");

function setup(activeChatId: ChatId | null): {
  markUnread: (chatId: ChatId) => Promise<void>;
  queryClient: QueryClient;
  setActive: (chatId: ChatId | null) => void;
} {
  const stores = createWindowStores();
  stores.shell.getState().setActiveChat(activeChatId);
  // No garbage-collection timer, so Jest can exit.
  const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  const wrapper = ({ children }: { children: React.ReactNode }): React.ReactElement =>
    React.createElement(
      QueryClientProvider,
      { client: queryClient },
      React.createElement(WindowStoresContext.Provider, { value: stores }, children),
    );
  const { result } = renderHook(() => useUpdateReplyUnread(), { wrapper });
  return { markUnread: result.current, queryClient, setActive: stores.shell.getState().setActiveChat };
}

describe("useUpdateReplyUnread", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSetUnread.mockResolvedValue(undefined);
  });

  it("marks a reply in a chat this window is not showing, and refreshes the chat list", async () => {
    const { markUnread, queryClient } = setup(OPEN);
    const invalidate = jest.spyOn(queryClient, "invalidateQueries");
    await act(() => markUnread(OTHER));
    expect(mockSetUnread).toHaveBeenCalledWith(OTHER, true);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.chats() });
  });

  it("leaves a reply in the chat on screen read", async () => {
    const { markUnread } = setup(OPEN);
    await act(() => markUnread(OPEN));
    expect(mockSetUnread).not.toHaveBeenCalled();
  });

  it("reads the open chat when the reply lands, not when the hook was made", async () => {
    const { markUnread, setActive } = setup(OTHER);
    setActive(OPEN);
    await act(() => markUnread(OPEN));
    expect(mockSetUnread).not.toHaveBeenCalled();
    setActive(null);
    await act(() => markUnread(OPEN));
    expect(mockSetUnread).toHaveBeenCalledWith(OPEN, true);
  });

  it("a failed write only warns", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    mockSetUnread.mockRejectedValue(new Error("disk"));
    const { markUnread } = setup(null);
    await expect(act(() => markUnread(OTHER))).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
  });
});
