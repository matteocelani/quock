// Toast queue as a volatile Zustand store. Replaces the previous `<ToastProvider>` Context wiring — the app root (`_layout.tsx`) reads the queue and hands it to the window's OverlayHost, and call sites push via `useToast()`. Auto-dismiss timers live in a module-level Map so they survive React tree changes but never leak across stores.

import { create } from "zustand";
import { TOAST_UNDO_DURATION_MS } from "@/lib/constants/magic-numbers";
import { type AppWindow, useMacWindowStore } from "@/lib/stores/macWindow.store";
import type { ToastAction, ToastGlyph, ToastHaptic, ToastItem, ToastTone } from "@/lib/types/toast";

// A failure takes longer to read than a confirmation: it names a file, says what went wrong, and often asks for a
// decision. Three seconds is enough to notice a success and not enough to finish reading an error.
const TOAST_DEFAULT_DURATION_MS = 3000;
const TOAST_INFO_DURATION_MS = 4000;
const TOAST_ERROR_DURATION_MS = 6000;

export interface ToastOptions {
  title: string;
  description?: string;
  tone?: ToastTone;
  duration?: number;
  action?: ToastAction;
  icon?: ToastGlyph;
  // Defaults from the tone; a refused limit (an info toast) asks for Warning itself.
  haptic?: ToastHaptic;
  // The Mac's window it is for, whichever is in front; while that one is closed it goes to the one in use.
  window?: AppWindow;
}

export function hapticFor(tone: ToastTone, haptic?: ToastHaptic): ToastHaptic | null {
  if (haptic !== undefined) return haptic;
  if (tone === "error") return "error";
  if (tone === "warning") return "warning";
  return null;
}

export function defaultDurationFor(tone: ToastTone, hasAction = false): number {
  if (tone === "error" || tone === "warning") return TOAST_ERROR_DURATION_MS;
  if (hasAction) return TOAST_UNDO_DURATION_MS;
  return tone === "info" ? TOAST_INFO_DURATION_MS : TOAST_DEFAULT_DURATION_MS;
}

// Decided once, as the toast comes: a click in another window does not carry it over there, and one that opens while it
// is up does not show it again. Without a window, the next one to open is the main one.
function windowFor(wanted: AppWindow | undefined): AppWindow {
  const { frontWindow, openWindows } = useMacWindowStore.getState();
  if (wanted !== undefined && openWindows.includes(wanted)) return wanted;
  return frontWindow === "none" ? "main" : frontWindow;
}

interface ToastState {
  items: readonly ToastItem[];
  // The new toast's id, for whoever has to take it down early.
  show: (options: ToastOptions) => number;
  dismiss: (id: number) => void;
  // Stops the clock on a toast VoiceOver is reading, so its action is still there when it is reached.
  hold: (id: number) => void;
}
// Module-level timer registry so dismissals can clean up after the timeout fires; map key is the toast id, value is the Node/RN timeout handle.
const timers: Map<number, ReturnType<typeof setTimeout>> = new Map();
let nextId = 1;

export const useToastStore = create<ToastState>((set, get) => ({
  items: [],
  show: (options): number => {
    const id = nextId++;
    const tone = options.tone ?? "info";
    const item: ToastItem = {
      id,
      title: options.title,
      tone,
      window: windowFor(options.window),
      duration: options.duration ?? defaultDurationFor(tone, options.action !== undefined),
    };
    if (options.description !== undefined) {
      item.description = options.description;
    }
    if (options.action !== undefined) {
      item.action = options.action;
    }
    if (options.icon !== undefined) {
      item.icon = options.icon;
    }
    const haptic = hapticFor(tone, options.haptic);
    if (haptic !== null) {
      item.haptic = haptic;
    }
    // Latest-wins: supersede any live toast (and cancel its timer) so the viewport can never regress to an older,
    // still-pending one when this one dismisses, and stale items never pile up holding timers.
    for (const prev of get().items) {
      const prevTimer = timers.get(prev.id);
      if (prevTimer) {
        clearTimeout(prevTimer);
        timers.delete(prev.id);
      }
    }
    set({ items: [item] });
    const timer = setTimeout(() => {
      get().dismiss(id);
    }, item.duration);
    timers.set(id, timer);
    return id;
  },
  hold: (id): void => {
    const t = timers.get(id);
    if (t) {
      clearTimeout(t);
      timers.delete(id);
    }
  },
  dismiss: (id): void => {
    set({ items: get().items.filter((t) => t.id !== id) });
    const t = timers.get(id);
    if (t) {
      clearTimeout(t);
      timers.delete(id);
    }
  },
}));
