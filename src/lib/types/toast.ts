// The toast's shape, shared by the queue (lib/stores/toast.store), the capsule that draws it (patterns/Toast) and the
// viewport that places it (layout/ToastViewport).

import type { AppWindow } from "@/lib/stores/macWindow.store";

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

export interface ToastItem {
  id: number;
  title: string;
  description?: string;
  tone: ToastTone;
  duration: number;
  action?: ToastAction;
  icon?: ToastGlyph;
  haptic?: ToastHaptic;
  // The one window that shows it.
  window: AppWindow;
}
