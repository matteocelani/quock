// The toast queue as one window shows it. The queue is the app's, but a toast belongs to the window the person was using
// when it came: with Settings open on the Mac, the same words must not show, and be read out, twice.

import { useMemo } from "react";
import type { AppWindow } from "@/lib/stores/macWindow.store";
import { useToastStore } from "@/lib/stores/toast.store";
import type { ToastItem } from "@/lib/types/toast";

export interface WindowToastQueue {
  current: ToastItem | undefined;
  onDismiss: (id: number) => void;
  onHold: (id: number) => void;
}

export function useWindowToastQueue(name: AppWindow): WindowToastQueue {
  const latest = useToastStore((s) => s.items[s.items.length - 1]);
  const onDismiss = useToastStore((s) => s.dismiss);
  const onHold = useToastStore((s) => s.hold);
  const current = latest?.window === name ? latest : undefined;
  return useMemo(() => ({ current, onDismiss, onHold }), [current, onDismiss, onHold]);
}
