// Toast queue as a volatile Zustand store. Replaces the previous `<ToastProvider>` Context wiring — the viewport (rendered in `_layout.tsx`) now reads the queue selectively, and call sites push via `useToast()`. Auto-dismiss timers live in a module-level Map so they survive React tree changes but never leak across stores.

import { create } from "zustand";
import {
  TOAST_DEFAULT_DURATION_MS,
  TOAST_ERROR_DURATION_MS,
  TOAST_INFO_DURATION_MS,
  TOAST_UNDO_DURATION_MS,
} from "@/lib/constants/magic-numbers";

export type ToastTone = "info" | "success" | "warning" | "error";
// A glyph that names the toast's subject instead of its tone (the bell on the notifications ask).
export type ToastGlyph = "bellRing";
// The haptic a toast plays as it lands: errors play Error, partial losses and refused limits play Warning.
export type ToastHaptic = "warning" | "error";

// A trailing button on the capsule (Undo, Try Again); the toast only takes taps when it has one.
export interface ToastAction {
  label: string;
  onPress: () => void;
}

export interface ToastOptions {
  title: string;
  description?: string;
  tone?: ToastTone;
  duration?: number;
  action?: ToastAction;
  icon?: ToastGlyph;
  // Defaults from the tone; a refused limit (an info toast) asks for Warning itself.
  haptic?: ToastHaptic;
}

export interface ToastItem {
  id: number;
  title: string;
  description?: string;
  tone: ToastTone;
  duration: number;
  action?: ToastAction;
  icon?: ToastGlyph;
  haptic?: ToastHaptic;
}

export function hapticFor(tone: ToastTone, haptic?: ToastHaptic): ToastHaptic | null {
  if (haptic !== undefined) return haptic;
  if (tone === "error") return "error";
  if (tone === "warning") return "warning";
  return null;
}

// A failure takes longer to read than a confirmation: it names a file, says what went wrong, and often asks for a
// decision. Three seconds is enough to notice a success and not enough to finish reading an error.

export function defaultDurationFor(tone: ToastTone, hasAction = false): number {
  if (tone === "error" || tone === "warning") return TOAST_ERROR_DURATION_MS;
  if (hasAction) return TOAST_UNDO_DURATION_MS;
  return tone === "info" ? TOAST_INFO_DURATION_MS : TOAST_DEFAULT_DURATION_MS;
}

interface ToastState {
  items: readonly ToastItem[];
  show: (options: ToastOptions) => void;
  dismiss: (id: number) => void;
  // Stops the clock on a toast VoiceOver is reading, so its action is still there when it is reached.
  hold: (id: number) => void;
}
// Module-level timer registry so dismissals can clean up after the timeout fires; map key is the toast id, value is the Node/RN timeout handle.
const timers: Map<number, ReturnType<typeof setTimeout>> = new Map();
let nextId = 1;

export const useToastStore = create<ToastState>((set, get) => ({
  items: [],
  show: (options): void => {
    const id = nextId++;
    const tone = options.tone ?? "info";
    const item: ToastItem = {
      id,
      title: options.title,
      tone,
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
