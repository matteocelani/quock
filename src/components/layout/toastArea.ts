import { componentLayout, sheetPrimitive } from "@/lib/design/tokens";
import type { Rect } from "@/lib/device/types";

// Where a toast sits over a surface that has a top bar of its own: under that bar, centred on the surface.
export interface ToastArea {
  x: number;
  width: number;
  top: number;
}

export function cardToastArea(card: Rect): ToastArea {
  const barBottom = card.y + sheetPrimitive.headTop + componentLayout.floatingHeader.orbHeight;
  return { x: card.x, width: card.width, top: barBottom + componentLayout.toast.topOffset };
}
