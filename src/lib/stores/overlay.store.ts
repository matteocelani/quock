// What the window has open over its content, as one union: opening one overlay closes whatever else was up. One store
// per window, made by createWindowStores.

import { createStore, useStore, type StoreApi } from "zustand";
import { useWindowStores } from "@/lib/contexts/WindowStoresContext";
import type { AnchorRect } from "@/lib/types/geometry";
import type { MessageId } from "@/lib/types/ids";

// "default" → the picker writes to settings.store.selectedModelName (persisted user preference).
// "current" → the picker pins the choice to the open chat (chats.model, via useChatModel).
export type ModelPickerMode = "default" | "current";
// Which tab the picker opens on; null lets it pick from the active model.
export type ModelPickerTab = "local" | "cloud" | null;

export interface ModelPickerRequest {
  mode: ModelPickerMode;
  tab: ModelPickerTab;
}

// A long-pressed reply unit: its key (`messageId:unitKey`) tints exactly that section, and the text is resolved from
// the chat cache when an action fires, never mirrored here.
export interface ExcerptTarget {
  key: string;
  anchor: AnchorRect;
}

// A sent photo open full screen; the viewer is mounted once by the chat screen, so a recycled row cannot take it along.
export interface ViewedPhoto {
  uri: string;
  filename: string;
  // When its message was sent, for the line under the name.
  sentAt: number;
}

export type Overlay =
  | ({ kind: "modelPicker" } & ModelPickerRequest)
  | { kind: "chatMenu" }
  | { kind: "attach" }
  | { kind: "sources"; messageId: MessageId }
  | ({ kind: "excerpt" } & ExcerptTarget)
  | { kind: "photo"; photo: ViewedPhoto };

export type OverlayKind = Overlay["kind"];

export interface OverlayState {
  open: Overlay | null;
  // The last picker request, excerpt target and photo outlive the close: each overlay animates out still drawing them.
  modelPicker: ModelPickerRequest;
  excerpt: ExcerptTarget;
  photo: ViewedPhoto | null;
  // Mounted sheet Modals; the main-tree toast viewport hides while > 0 so only the sheet-hosted one paints.
  openSheetCount: number;
  openModelPicker: (mode: ModelPickerMode, tab?: ModelPickerTab) => void;
  openChatMenu: () => void;
  openAttach: () => void;
  openSources: (messageId: MessageId) => void;
  openExcerptMenu: (key: string, anchor: AnchorRect) => void;
  openPhoto: (photo: ViewedPhoto) => void;
  // Closes the overlay only if it is the one open, so a late close never takes down whatever replaced it.
  close: (kind: OverlayKind) => void;
  // Drops the tint once the excerpt menu's exit animation has finished, not when it starts.
  clearExcerptHighlight: () => void;
  pushSheet: () => void;
  popSheet: () => void;
}

export type OverlayStore = StoreApi<OverlayState>;

export function createOverlayStore(): OverlayStore {
  return createStore<OverlayState>((set) => ({
    open: null,
    modelPicker: { mode: "current", tab: null },
    excerpt: { key: "", anchor: { top: 0, bottom: 0, left: 0, width: 0 } },
    photo: null,
    openSheetCount: 0,
    openModelPicker: (mode, tab = null): void => {
      set({ open: { kind: "modelPicker", mode, tab }, modelPicker: { mode, tab } });
    },
    openChatMenu: (): void => {
      set({ open: { kind: "chatMenu" } });
    },
    openAttach: (): void => {
      set({ open: { kind: "attach" } });
    },
    openSources: (messageId): void => {
      set({ open: { kind: "sources", messageId } });
    },
    openExcerptMenu: (key, anchor): void => {
      set({ open: { kind: "excerpt", key, anchor }, excerpt: { key, anchor } });
    },
    openPhoto: (photo): void => {
      set({ open: { kind: "photo", photo }, photo });
    },
    close: (kind): void => {
      set((s) => (s.open?.kind === kind ? { open: null } : {}));
    },
    clearExcerptHighlight: (): void => {
      set((s) => ({ excerpt: { ...s.excerpt, key: "" } }));
    },
    pushSheet: (): void => {
      set((s) => ({ openSheetCount: s.openSheetCount + 1 }));
    },
    popSheet: (): void => {
      set((s) => ({ openSheetCount: Math.max(0, s.openSheetCount - 1) }));
    },
  }));
}

export function useOverlayStore<T>(selector: (state: OverlayState) => T): T {
  return useStore(useWindowStores().overlay, selector);
}

// For reads inside callbacks that must see the latest value without subscribing.
export function useOverlayStoreApi(): OverlayStore {
  return useWindowStores().overlay;
}

export function isOverlayOpen(state: OverlayState, kind: OverlayKind): boolean {
  return state.open?.kind === kind;
}
