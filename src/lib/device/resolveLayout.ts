import {
  layoutMetrics,
  macColumnWidest,
  presentationSize,
  railMetrics,
  sizeClassBreakpoint,
  type LayoutMetrics,
} from "@/lib/design/tokens/layout";
import type {
  BarLeading,
  BarPlacement,
  Insets,
  LayoutInput,
  LayoutSpec,
  Rect,
  SidebarMode,
  Size,
  SizeClass,
} from "@/lib/device/types";

// Beside a rail the system leaves the top free, so the window keeps its own margin there. An iPad window's own controls
// cover its leading corner, so the page starts below them.
function resolveInsets({ insets, rail, controlsTop }: LayoutInput): Insets {
  return { ...insets, top: Math.max(insets.top, controlsTop, rail > 0 ? railMetrics.topInset : 0) };
}

interface ModalTarget {
  width: number;
  height: number;
  heightInset: number;
}

// Where overlays may sit: alerts, sheets, and the area a folded pose fills with the modal.
interface OverlayAreas {
  display: Rect;
  alert: Rect;
  sheet: Rect;
  folded: Rect | null;
}

function centred(size: Size, area: Rect): Rect {
  return {
    x: area.x + Math.round((area.width - size.width) / 2),
    y: area.y + Math.round((area.height - size.height) / 2),
    width: size.width,
    height: size.height,
  };
}

function inset(area: Rect, side: number, top: number, bottom: number): Rect {
  return {
    x: area.x + side,
    y: area.y + top,
    width: area.width - side * 2,
    height: area.height - top - bottom,
  };
}

function fit(target: ModalTarget, area: Rect): Size {
  return {
    width: Math.min(target.width, area.width),
    height: Math.min(target.height, area.height - target.heightInset),
  };
}

function resolveSizeClass(input: LayoutInput): SizeClass {
  if (input.sizeClass !== null) return input.sizeClass;
  return input.window.width >= sizeClassBreakpoint.regularMinWidth
    ? "regular"
    : "compact";
}

// The column grows with the text up to its widest, and the person's bubbles with the column.
function macMetrics(textScale: number): LayoutMetrics {
  const { mac } = layoutMetrics;
  const columnMax = Math.min(macColumnWidest, Math.round(mac.columnMax * Math.max(1, textScale)));
  return { ...mac, columnMax, bubbleMax: Math.round((mac.bubbleMax * columnMax) / mac.columnMax) };
}

function resolveMetrics(
  input: LayoutInput,
  sizeClass: SizeClass,
): LayoutMetrics {
  if (input.idiom === "mac") return macMetrics(input.textScale ?? 1);
  return sizeClass === "compact" ? layoutMetrics.compact : layoutMetrics.regular;
}

// Tiled or split around a fold, the sidebar sits beside the content instead of sliding over it.
export function isSidebarBeside(mode: SidebarMode): boolean {
  return mode === "tiled" || mode === "split";
}

// The frames win over "size class, not orientation": iPad portrait lays the sidebar over, landscape tiles it, unless the
// page beside it would be narrower than an iPhone.
function resolveSidebarMode(
  input: LayoutInput,
  sizeClass: SizeClass,
  metrics: LayoutMetrics,
): SidebarMode {
  if (input.systemSidebar) return input.systemSidebar.isOverlay ? "overlay" : "tiled";
  if (sizeClass === "compact") return "drawer";
  if (input.pose.kind === "book" && input.pose.fold !== null) return "split";
  const { window, rail } = input;
  const hasRoom = window.width - rail - metrics.sidebarWidth >= sizeClassBreakpoint.tiledPaneMinWidth;
  return window.width > window.height && hasRoom ? "tiled" : "overlay";
}

// Nothing interactive rests in the fold: a book keeps overlays in its trailing half, a table puts alerts on top and sheets on the base.
function resolveOverlayAreas(input: LayoutInput): OverlayAreas {
  const { window, pose, rail } = input;
  const display = {
    x: 0,
    y: 0,
    width: window.width - rail,
    height: window.height,
  };
  const { foldMargin, tabletopSheet } = presentationSize;
  if (pose.kind === "book" && pose.fold !== null) {
    const left = pose.fold.x + pose.fold.width;
    const half = {
      x: left,
      y: 0,
      width: display.width - left,
      height: window.height,
    };
    return {
      display,
      alert: half,
      sheet: half,
      folded: inset(half, foldMargin, foldMargin, foldMargin),
    };
  }
  if (pose.kind === "tabletop" && pose.fold !== null) {
    const baseTop = pose.fold.y + pose.fold.height;
    const base = {
      x: 0,
      y: baseTop,
      width: window.width,
      height: window.height - baseTop,
    };
    const { side, top, bottom } = tabletopSheet;
    return {
      display,
      alert: { x: 0, y: 0, width: window.width, height: pose.fold.y },
      sheet: base,
      folded: inset(base, side, top, bottom),
    };
  }
  return { display, alert: display, sheet: display, folded: null };
}

// Folded, the modal fills its area; flat, it takes the tier for the window's short side, centred.
function resolvePresentation(
  input: LayoutInput,
  areas: OverlayAreas,
): { modal: Rect; formSheet: Rect } {
  const sizes =
    input.idiom === "mac" ? presentationSize.mac : presentationSize.regular;
  if (areas.folded !== null) {
    const area = areas.folded;
    const sheet = fit({ ...sizes.formSheet, heightInset: 0 }, area);
    return { modal: area, formSheet: centred(sheet, area) };
  }
  const { controlsTop } = input;
  const display = { ...areas.display, y: controlsTop, height: areas.display.height - controlsTop };
  const shortSide = Math.min(input.window.width, input.window.height);
  const tier = sizes.modalTiers.reduce<ModalTarget>(
    (picked, next) => (shortSide >= next.minShortSide ? next : picked),
    sizes.modalTiers[0],
  );
  return {
    modal: centred(fit(tier, display), display),
    formSheet: centred(fit(sizes.formSheet, display), display),
  };
}

export function resolveLayout(input: LayoutInput): LayoutSpec {
  const { window, pose } = input;
  const insets = resolveInsets(input);
  const sizeClass = resolveSizeClass(input);
  const base = resolveMetrics(input, sizeClass);
  const mode = resolveSidebarMode(input, sizeClass, base);
  // Half a folded Duo is narrower than an iPhone: the composer reaches past the column there as it does on one.
  const metrics = mode === "split" ? { ...base, composerBleed: layoutMetrics.compact.composerBleed } : base;
  const areas = resolveOverlayAreas(input);
  const contentRight = areas.display.width;
  const fold = pose.kind === "flat" ? null : pose.fold;

  const isHidden = input.systemSidebar
    ? !input.systemSidebar.isVisible
    : input.isSidebarHidden && mode === "tiled";
  const sidebarWidth =
    mode === "drawer"
      ? Math.round(contentRight * metrics.drawerRatio)
      : mode === "split" && fold !== null
        ? fold.x
        : (input.systemSidebar?.width ?? metrics.sidebarWidth);
  const inset = input.systemSidebar?.inset ?? 0;
  const paneLeft =
    mode === "split" && fold !== null
      ? fold.x + fold.width
      : mode === "tiled" && !isHidden
        ? sidebarWidth + inset * 2
        : 0;
  const pane = {
    x: paneLeft,
    y: 0,
    width: contentRight - paneLeft,
    height: window.height,
  };

  const margin = metrics.margin;
  const columnWidth = Math.min(metrics.columnMax, pane.width - margin * 2);
  const column = {
    x: pane.x + Math.round((pane.width - columnWidth) / 2),
    width: columnWidth,
  };

  const placement: BarPlacement =
    input.rail > 0 ? "rail" : sizeClass === "regular" ? "toolbar" : "floating";
  const leading: BarLeading =
    sizeClass === "compact"
      ? "chats"
      : isSidebarBeside(mode) && !isHidden
        ? "none"
        : "toggle";

  const safeBottom = window.height - insets.bottom;
  const tableFold = pose.kind === "tabletop" ? fold : null;
  const reading = {
    x: pane.x,
    y: insets.top,
    width: pane.width,
    height: (tableFold?.y ?? safeBottom) - insets.top,
  };
  const baseTop = tableFold === null ? null : tableFold.y + tableFold.height;
  const composer =
    baseTop === null
      ? reading
      : {
          x: pane.x,
          y: baseTop,
          width: pane.width,
          height: safeBottom - baseTop,
        };
  const toastWidth = Math.min(metrics.toastMax ?? column.width, column.width);
  const toast = {
    x: column.x + Math.round((column.width - toastWidth) / 2),
    y: reading.y,
    width: toastWidth,
    height: reading.height,
  };
  const presentation =
    sizeClass === "regular" ? resolvePresentation(input, areas) : null;

  return {
    window,
    insets,
    idiom: input.idiom,
    sizeClass,
    pose: pose.kind,
    hasPointer: input.hasPointer,
    hasHardwareKeyboard: input.hasHardwareKeyboard,
    sidebar: {
      mode,
      width: sidebarWidth,
      inset,
      isHidden,
      hasNewChat: sizeClass === "compact",
      isToggleInline: placement === "rail",
    },
    pane,
    column,
    margin,
    bar: { placement, leading, railWidth: input.rail },
    regions: {
      display: areas.display,
      reading,
      composer,
      alert: areas.alert,
      toast,
      sheet: areas.sheet,
    },
    modal: presentation?.modal ?? null,
    formSheet: presentation?.formSheet ?? null,
    metrics,
  };
}
