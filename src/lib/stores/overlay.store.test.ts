import { describe, expect, it } from "@jest/globals";
import { createOverlayStore } from "@/lib/stores/overlay.store";
import { createShellStore } from "@/lib/stores/shell.store";
import { asMessageId } from "@/lib/types/ids";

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

  it("keeps the picker request, excerpt target and photo after close, for the exit animation", () => {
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
  });

  it("counts mounted sheets and never below zero", () => {
    const store = createOverlayStore();
    store.getState().pushSheet();
    store.getState().popSheet();
    store.getState().popSheet();
    expect(store.getState().openSheetCount).toBe(0);
  });

  it("makes separate stores per window", () => {
    const first = createShellStore();
    const second = createShellStore();
    first.getState().openSidebar();
    expect(first.getState().isSidebarOpen).toBe(true);
    expect(second.getState().isSidebarOpen).toBe(false);
  });
});
