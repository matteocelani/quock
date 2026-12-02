// Pure size-class rules for regular width (iPad, Mac window); the hook in useLayout.ts only feeds them the window.

import { regularLayout, sheetPrimitive } from "@/lib/design/tokens";

export interface Size {
  width: number;
  height: number;
}

export function isRegularWidth(width: number): boolean {
  return width >= regularLayout.minWidth;
}

// Portrait keeps the sidebar as an overlay, so the conversation is never squeezed beside it.
export function isSidebarTiled(width: number, height: number): boolean {
  return isRegularWidth(width) && width > height;
}

function fit(target: Size, inset: number, window: Size): Size {
  return {
    width: Math.min(target.width, window.width),
    height: Math.min(target.height, window.height - inset),
  };
}

// Model picker modal: 600x760, and 620x780 on a 13-inch class screen.
export function modalSize(window: Size): Size {
  const { modal, modalLarge } = regularLayout;
  const isLarge = Math.min(window.width, window.height) >= modalLarge.minShortSide;
  return isLarge
    ? fit(modalLarge, modalLarge.heightInset, window)
    : fit(modal, modal.heightInset, window);
}

export function formSheetSize(window: Size): Size {
  return fit(regularLayout.formSheet, regularLayout.formSheet.heightInset, window);
}

// Width of a bottom-sheet card on a wide display, or null while the phone's full-width inset card applies.
export function bottomSheetWidth(windowWidth: number): number | null {
  const full = windowWidth - sheetPrimitive.insetMargin * 2;
  return isRegularWidth(windowWidth) && full > regularLayout.bottomSheetMaxWidth
    ? regularLayout.bottomSheetMaxWidth
    : null;
}
