import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, renderHook } from "@testing-library/react-native";
import React from "react";
import { WindowStoresContext, type WindowStores } from "@/lib/contexts/WindowStoresContext";
import { timingsNamed } from "@/lib/design/tokens";
import type { SidebarMode } from "@/lib/device/types";
import { createWindowStores } from "@/lib/stores/windowStores";
import { asChatId, asMessageId, type ChatId } from "@/lib/types/ids";
import { useChatCommands, type ChatCommands } from "@/modules/chat/hooks/useChatCommands";

const mockReplace = jest.fn<(href: unknown) => void>();
const mockPush = jest.fn<(href: string) => void>();
const mockAskToNotify = jest.fn<(leaving: ChatId | null) => void>();
let mockSidebarMode: SidebarMode = "drawer";
// The order the hook promises: ask about the chat being left, navigate, then close the drawer.
const order: string[] = [];

jest.mock("expo-router", () => ({
  useRouter: (): object => ({ replace: mockReplace, push: mockPush }),
}));
jest.mock("@/lib/device/DeviceProvider", () => ({
  useDevice: (): object => ({ sidebar: { mode: mockSidebarMode } }),
}));
jest.mock("@/modules/chat/hooks/useNotifyAsk", () => ({
  useNotifyAsk: (): ((leaving: ChatId | null) => void) => mockAskToNotify,
}));

const OPEN = asChatId("chat-open");
const PICKED = asChatId("chat-picked");

function setup(currentChatId: ChatId | null = OPEN): { commands: () => ChatCommands; stores: WindowStores } {
  const stores = createWindowStores();
  const wrapper = ({ children }: { children: React.ReactNode }): React.ReactElement =>
    React.createElement(WindowStoresContext.Provider, { value: stores }, children);
  const { result } = renderHook(() => useChatCommands(currentChatId), { wrapper });
  return { commands: (): ChatCommands => result.current, stores };
}

describe("useChatCommands", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    mockSidebarMode = "drawer";
    order.length = 0;
    mockAskToNotify.mockImplementation(() => order.push("ask"));
    mockReplace.mockImplementation(() => order.push("navigate"));
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  describe("selectChat and newChat", () => {
    it("asks to notify about the chat being left, navigates, then closes the drawer", () => {
      const { commands, stores } = setup();
      stores.shell.getState().openSidebar();
      stores.shell.subscribe((s) => {
        if (!s.isSidebarOpen) order.push("close");
      });
      act(() => commands().selectChat(PICKED));
      expect(mockAskToNotify).toHaveBeenCalledWith(OPEN);
      expect(mockReplace).toHaveBeenCalledWith(`/c/${PICKED}`);
      expect(order).toEqual(["ask", "navigate", "close"]);
      expect(stores.shell.getState().isSidebarOpen).toBe(false);
    });

    it("opens a search hit at its message, and an answer notification without a term", () => {
      const { commands } = setup();
      act(() => commands().selectChat(PICKED, { messageId: asMessageId(9), query: "kyoto" }));
      expect(mockReplace).toHaveBeenLastCalledWith({
        pathname: "/c/[chatId]",
        params: { chatId: PICKED, messageId: "9", q: "kyoto" },
      });
      act(() => commands().selectChat(PICKED, { messageId: asMessageId(9), query: "" }));
      expect(mockReplace).toHaveBeenLastCalledWith({ pathname: "/c/[chatId]", params: { chatId: PICKED, messageId: "9" } });
    });

    it("New Chat asks first too, even from `/c` where no chat is open", () => {
      const { commands } = setup(null);
      act(() => commands().run("newChat"));
      expect(mockAskToNotify).toHaveBeenCalledWith(null);
      expect(mockReplace).toHaveBeenCalledWith("/c");
      expect(order).toEqual(["ask", "navigate"]);
    });
  });

  describe("searchChats", () => {
    it("with a closed drawer, opens it and focuses search once it has finished opening", () => {
      const { commands, stores } = setup();
      act(() => commands().run("searchChats"));
      expect(stores.shell.getState().isSidebarOpen).toBe(true);
      expect(stores.shell.getState().chatSearchFocusSignal).toBe(0);
      act(() => jest.advanceTimersByTime(timingsNamed.drawerOpen));
      expect(stores.shell.getState().chatSearchFocusSignal).toBe(1);
    });

    it("with the drawer already out, focuses search at once", () => {
      const { commands, stores } = setup();
      stores.shell.getState().openSidebar();
      act(() => commands().searchChats());
      expect(stores.shell.getState().chatSearchFocusSignal).toBe(1);
    });

    it.each(["tiled", "split"] as const)("beside the page (%s), shows a hidden sidebar and focuses at once", (mode) => {
      mockSidebarMode = mode;
      const { commands, stores } = setup();
      stores.shell.getState().setSidebarHidden(true);
      act(() => commands().searchChats());
      expect(stores.shell.getState()).toMatchObject({ isSidebarHidden: false, isSidebarOpen: false, chatSearchFocusSignal: 1 });
      act(() => jest.runOnlyPendingTimers());
      expect(stores.shell.getState().chatSearchFocusSignal).toBe(1);
    });
  });

  it("Settings pushes over the chat, asking nothing", () => {
    const { commands } = setup();
    act(() => commands().run("openSettings"));
    expect(mockPush).toHaveBeenCalledWith("/settings");
    expect(mockAskToNotify).not.toHaveBeenCalled();
  });
});
