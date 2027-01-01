import type { LayoutMetrics } from "@/lib/design/tokens/layout";

export type Idiom = "phone" | "pad" | "mac";
export type SizeClass = "compact" | "regular";
export type PoseKind = "flat" | "book" | "tabletop";
export type SidebarMode = "drawer" | "overlay" | "tiled" | "split";
export type BarPlacement = "floating" | "toolbar" | "rail";
// What the bar's leading slot holds: the Chats orb, the sidebar toggle, or nothing while the sidebar shows.
export type BarLeading = "chats" | "toggle" | "none";

export interface Size {
  width: number;
  height: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface Pose {
  kind: PoseKind;
  // The hinge band in window coordinates; null when flat.
  fold: Rect | null;
}

export interface SystemSidebar {
  // Room around a panel that floats inside the window; the page starts as far after it.
  inset?: number;
  width: number;
  isVisible: boolean;
  isOverlay: boolean;
}

export interface LayoutInput {
  window: Size;
  insets: Insets;
  idiom: Idiom;
  // The system trait when native code reports it; null falls back to the window width.
  sizeClass: SizeClass | null;
  pose: Pose;
  // Where the page may start below an iPad window's own controls, which sit in its leading corner; 0 without any.
  controlsTop: number;
  // Width of the Duo's trailing system rail (camera, status bar, controls); 0 elsewhere.
  rail: number;
  hasPointer: boolean;
  hasHardwareKeyboard: boolean;
  // User state, not a device fact: a tiled sidebar the user toggled off.
  isSidebarHidden: boolean;
  // The sidebar the system itself lays out and animates (the Mac's); absent where we draw our own.
  systemSidebar?: SystemSidebar | null;
  // The reading size chosen in a Mac window, over the drawn one; the column grows with it.
  textScale?: number;
}

export interface LayoutSpec {
  window: Size;
  insets: Insets;
  idiom: Idiom;
  sizeClass: SizeClass;
  pose: PoseKind;
  hasPointer: boolean;
  hasHardwareKeyboard: boolean;
  // hasNewChat: the page's own New chat is out of reach under a drawer. isToggleInline: the window is short beside the
  // Duo's rail, so the toggle shares the title's row.
  sidebar: { mode: SidebarMode; width: number; inset: number; isHidden: boolean; hasNewChat: boolean; isToggleInline: boolean };
  // Where the conversation lives: the window less the rail, a tiled sidebar or the leading half of a fold.
  pane: Rect;
  // The reading column in window coordinates: thread, composer, banner and empty state share its edges.
  column: { x: number; width: number };
  margin: number;
  // railWidth: the Duo's trailing system rail, which holds the controls; 0 elsewhere.
  bar: { placement: BarPlacement; leading: BarLeading; railWidth: number };
  regions: {
    // The window less the rail: menus and popovers clamp to it.
    display: Rect;
    reading: Rect;
    composer: Rect;
    alert: Rect;
    toast: Rect;
    sheet: Rect;
  };
  // Centred model modal and Settings form sheet on regular width; null on compact, where a sheet or a page is used.
  modal: Rect | null;
  formSheet: Rect | null;
  metrics: LayoutMetrics;
}
