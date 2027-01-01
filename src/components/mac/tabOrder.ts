// Where Tab goes in the main window: text fields and lists always, the composer's buttons too once the Mac's
// "Keyboard navigation" is on. The parts on screen put themselves here, so one that is hidden or dimmed is passed over.

import { macShell } from "@/lib/mac/macShell";

const TAB_ORDER = ["composer", "attach", "webSearch", "thinking", "model", "send", "chatSearch", "chatList"] as const;
export type TabStop = (typeof TAB_ORDER)[number];

const WITHOUT_NAVIGATION: readonly TabStop[] = ["composer", "chatSearch", "chatList"];

interface PlacedStop {
  stop: TabStop;
  focus: () => void;
}

const placed: PlacedStop[] = [];

export function placeTabStop(stop: TabStop, focus: () => void): () => void {
  const own: PlacedStop = { stop, focus };
  placed.push(own);
  return () => {
    const index = placed.indexOf(own);
    if (index !== -1) placed.splice(index, 1);
  };
}

// Null when there is nowhere else to go.
export function nextTabStop(from: TabStop, isBack: boolean): TabStop | null {
  // Read at each press: the person can change it in System Settings while Quock runs.
  const allowed = macShell.isKeyboardNavigationOn() ? TAB_ORDER : WITHOUT_NAVIGATION;
  const stops = allowed.filter((stop) => stop === from || placed.some((other) => other.stop === stop));
  const next = stops[(stops.indexOf(from) + (isBack ? stops.length - 1 : 1)) % stops.length];
  return next === undefined || next === from ? null : next;
}

export function moveTab(from: TabStop, isBack: boolean): void {
  const next = nextTabStop(from, isBack);
  if (next === null) return;
  // The newest part on screen is asked first, as for the menu bar.
  [...placed].reverse().find((other) => other.stop === next)?.focus();
}
