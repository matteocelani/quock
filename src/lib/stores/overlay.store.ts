// What the window has open over its content, as one union: opening one overlay closes whatever else was up. One store
// per window, made by createWindowStores.

import { useEffect } from "react";
import { createStore, useStore, type StoreApi } from "zustand";
import { useWindowStores } from "@/lib/contexts/WindowStoresContext";
import type { AnchorRect } from "@/lib/types/geometry";
import type { ChatId, MessageId } from "@/lib/types/ids";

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

// A sent photo open full screen; the viewer is mounted once per window by ChatOverlays, so a recycled row cannot take it along.
export interface ViewedPhoto {
  uri: string;
  filename: string;
  // When its message was sent, for the line under the name.
  sentAt: number;
  // The pictures of its message, itself included, where the viewer steps from one to the next (Mac).
  siblings?: readonly Pick<ViewedPhoto, "uri" | "filename">[];
}

export type Overlay =
  | ({ kind: "modelPicker" } & ModelPickerRequest)
  // An item already picked in the system menu, for the chat menu to run on that chat without drawing its own.
  | { kind: "chatMenu"; pick?: ChatMenuPick }
  | { kind: "attach" }
  | { kind: "sources"; messageId: MessageId }
  | ({ kind: "excerpt" } & ExcerptTarget)
  | { kind: "photo"; photo: ViewedPhoto };

export type OverlayKind = Overlay["kind"];

export interface ChatMenuPick {
  chatId: ChatId;
  itemId: string;
}

// Drawn over one chat's turns: left open when the chat changes, the next mount of their row would raise them again.
const CHAT_OVERLAYS: ReadonlySet<OverlayKind> = new Set<OverlayKind>(["sources", "excerpt", "photo"]);

export interface OverlayState {
  open: Overlay | null;
  // The last picker request, excerpt target, photo and sourced reply outlive the close: each overlay animates out still
  // drawing them.
  modelPicker: ModelPickerRequest;
  excerpt: ExcerptTarget;
  photo: ViewedPhoto | null;
  sourcesMessageId: MessageId | null;
  openModelPicker: (mode: ModelPickerMode, tab?: ModelPickerTab) => void;
  openChatMenu: () => void;
  pickChatMenuItem: (chatId: ChatId, itemId: string) => void;
  openAttach: () => void;
  openSources: (messageId: MessageId) => void;
  openExcerptMenu: (key: string, anchor: AnchorRect) => void;
  openPhoto: (photo: ViewedPhoto) => void;
  // Past the last one it starts again from the first.
  stepPhoto: (step: 1 | -1) => void;
  // Closes the overlay only if it is the one open, so a late close never takes down whatever replaced it.
  close: (kind: OverlayKind) => void;
  // Closes whatever belongs to the chat being left, and drops its excerpt tint.
  closeChatOverlays: () => void;
  // Drops the tint once the excerpt menu's exit animation has finished, not when it starts.
  clearExcerptHighlight: () => void;
  // Back to a fresh window, for the dev previews that must not inherit the last one's overlay.
  reset: () => void;
}

export type OverlayStore = StoreApi<OverlayState>;

type OverlayData = Pick<OverlayState, "open" | "modelPicker" | "excerpt" | "photo" | "sourcesMessageId">;

const INITIAL_OVERLAY: OverlayData = {
  open: null,
  modelPicker: { mode: "current", tab: null },
  excerpt: { key: "", anchor: { top: 0, bottom: 0, left: 0, width: 0 } },
  photo: null,
  sourcesMessageId: null,
};

export function createOverlayStore(): OverlayStore {
  return createStore<OverlayState>((set) => ({
    ...INITIAL_OVERLAY,
    reset: (): void => {
      set(INITIAL_OVERLAY);
    },
    openModelPicker: (mode, tab = null): void => {
      set({ open: { kind: "modelPicker", mode, tab }, modelPicker: { mode, tab } });
    },
    openChatMenu: (): void => {
      set({ open: { kind: "chatMenu" } });
    },
    pickChatMenuItem: (chatId, itemId): void => {
      set({ open: { kind: "chatMenu", pick: { chatId, itemId } } });
    },
    openAttach: (): void => {
      set({ open: { kind: "attach" } });
    },
    openSources: (messageId): void => {
      set({ open: { kind: "sources", messageId }, sourcesMessageId: messageId });
    },
    openExcerptMenu: (key, anchor): void => {
      set({ open: { kind: "excerpt", key, anchor }, excerpt: { key, anchor } });
    },
    openPhoto: (photo): void => {
      set({ open: { kind: "photo", photo }, photo });
    },
    stepPhoto: (step): void => {
      set((s) => {
        const siblings = s.photo?.siblings ?? [];
        if (s.open?.kind !== "photo" || s.photo === null || siblings.length < 2) return {};
        const index = siblings.findIndex(({ uri }) => uri === s.photo?.uri);
        const photo = { ...s.photo, ...siblings[(index + step + siblings.length) % siblings.length] };
        return { open: { kind: "photo", photo }, photo };
      });
    },
    close: (kind): void => {
      set((s) => (s.open?.kind === kind ? { open: null } : {}));
    },
    closeChatOverlays: (): void => {
      set((s) => ({
        ...(s.open !== null && CHAT_OVERLAYS.has(s.open.kind) ? { open: null } : {}),
        excerpt: { ...s.excerpt, key: "" },
      }));
    },
    clearExcerptHighlight: (): void => {
      set((s) => ({ excerpt: { ...s.excerpt, key: "" } }));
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

// Mounted once per chat screen: a notification tap, a branch or a pick from the drawer swaps the chat under its sheets.
export function useCloseChatOverlaysOnLeave(chatId: ChatId): void {
  const closeChatOverlays = useOverlayStore((s) => s.closeChatOverlays);
  useEffect(() => closeChatOverlays, [chatId, closeChatOverlays]);
}
