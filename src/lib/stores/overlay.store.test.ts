import { describe, expect, it } from "@jest/globals";
import { act, renderHook } from "@testing-library/react-native";
import React from "react";
import { WindowStoresContext } from "@/lib/contexts/WindowStoresContext";
import { createOverlayStore, useCloseChatOverlaysOnLeave, type OverlayStore } from "@/lib/stores/overlay.store";
import { createWindowStores } from "@/lib/stores/windowStores";
import { asChatId, asMessageId, type ChatId } from "@/lib/types/ids";

const ANCHOR = { top: 10, bottom: 40, left: 16, width: 300 };

describe("overlay store", () => {
  it("holds one overlay at a time: opening one replaces the other", () => {
    const store = createOverlayStore();
    store.getState().openAttach();
    store.getState().openModelPicker("current", "local");
    expect(store.getState().open).toEqual({ kind: "modelPicker", mode: "current", tab: "local" });
    store.getState().openSources(asMessageId(4));
    expect(store.getState().open).toEqual({ kind: "sources", messageId: asMessageId(4) });
  });

  it("a late close of another overlay leaves the open one alone", () => {
    const store = createOverlayStore();
    store.getState().openChatMenu();
    store.getState().close("modelPicker");
    expect(store.getState().open?.kind).toBe("chatMenu");
    store.getState().close("chatMenu");
    expect(store.getState().open).toBeNull();
  });

  it("a pick from the system menu is a chat menu holding the item, and closes like one", () => {
    const store = createOverlayStore();
    store.getState().pickChatMenuItem(asChatId("chat-a"), "rename");
    expect(store.getState().open).toEqual({
      kind: "chatMenu",
      pick: { chatId: asChatId("chat-a"), itemId: "rename" },
    });
    store.getState().close("chatMenu");
    expect(store.getState().open).toBeNull();
  });

  it("keeps the picker request, excerpt target, photo and sourced reply after close, for the exit animation", () => {
    const store = createOverlayStore();
    store.getState().openModelPicker("default");
    store.getState().close("modelPicker");
    expect(store.getState().modelPicker).toEqual({ mode: "default", tab: null });
    store.getState().openExcerptMenu("4:p0", ANCHOR);
    store.getState().close("excerpt");
    expect(store.getState().excerpt).toEqual({ key: "4:p0", anchor: ANCHOR });
    store.getState().clearExcerptHighlight();
    expect(store.getState().excerpt).toEqual({ key: "", anchor: ANCHOR });
    const photo = { uri: "file://a.jpg", filename: "a.jpg", sentAt: 1 };
    store.getState().openPhoto(photo);
    store.getState().close("photo");
    expect(store.getState().photo).toEqual(photo);
    store.getState().openSources(asMessageId(7));
    store.getState().close("sources");
    expect(store.getState().sourcesMessageId).toBe(asMessageId(7));
  });

  describe("leaving a chat", () => {
    const A = asChatId("chat-a");
    const B = asChatId("chat-b");

    function mountChat(chatId: ChatId): { overlay: OverlayStore; switchTo: (next: ChatId) => void; leave: () => void } {
      const stores = createWindowStores();
      const wrapper = ({ children }: { children: React.ReactNode }): React.ReactElement =>
        React.createElement(WindowStoresContext.Provider, { value: stores }, children);
      const { rerender, unmount } = renderHook((id: ChatId) => useCloseChatOverlaysOnLeave(id), { wrapper, initialProps: chatId });
      return { overlay: stores.overlay, switchTo: (next): void => rerender(next), leave: unmount };
    }

    // The notification tap: Sources open under reply 4 in chat A, then the screen moves to chat B.
    it("closes the Sources sheet, so going back to the reply does not raise it again", () => {
      const { overlay, switchTo } = mountChat(A);
      act(() => overlay.getState().openSources(asMessageId(4)));
      act(() => switchTo(B));
      expect(overlay.getState().open).toBeNull();
    });

    it("closes the excerpt menu and drops its tint, and the photo viewer", () => {
      const { overlay, switchTo } = mountChat(A);
      act(() => overlay.getState().openExcerptMenu("4:p0", ANCHOR));
      act(() => switchTo(B));
      expect(overlay.getState().open).toBeNull();
      expect(overlay.getState().excerpt.key).toBe("");
      act(() => overlay.getState().openPhoto({ uri: "file://a.jpg", filename: "a.jpg", sentAt: 1 }));
      act(() => switchTo(A));
      expect(overlay.getState().open).toBeNull();
    });

    it("closes them when the chat screen goes", () => {
      const { overlay, leave } = mountChat(A);
      act(() => overlay.getState().openSources(asMessageId(4)));
      act(() => leave());
      expect(overlay.getState().open).toBeNull();
    });

    it("leaves the window's own overlays alone", () => {
      const { overlay, switchTo } = mountChat(A);
      act(() => overlay.getState().openModelPicker("current"));
      act(() => switchTo(B));
      expect(overlay.getState().open?.kind).toBe("modelPicker");
      act(() => overlay.getState().openChatMenu());
      act(() => switchTo(A));
      expect(overlay.getState().open?.kind).toBe("chatMenu");
    });

    it("a re-render of the same chat closes nothing", () => {
      const { overlay, switchTo } = mountChat(A);
      act(() => overlay.getState().openSources(asMessageId(4)));
      act(() => switchTo(A));
      expect(overlay.getState().open).toEqual({ kind: "sources", messageId: asMessageId(4) });
    });
  });
});
