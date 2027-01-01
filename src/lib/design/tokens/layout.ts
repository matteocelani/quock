import { composerCard } from "@/lib/design/tokens/components/composer";
import { userBubble } from "@/lib/design/tokens/components/conversation";
import { drawer } from "@/lib/design/tokens/components/drawer";
import { radius, size } from "@/lib/design/tokens/foundation";

// UIKit's split point: it keeps the Duo inner portrait (669) regular and an 11-inch half split (597) compact.
export const sizeClassBreakpoint = {
  regularMinWidth: 600,
  // The least a tiled sidebar leaves the page: the composer's row with Search and Thinking both on.
  tiledPaneMinWidth: 390,
} as const;

const compact = {
  margin: 16,
  columnMax: composerCard.maxWidth,
  // Welcome and Consent: the column's own cap on compact, their narrower centred column on regular width.
  onboardingColumnMax: composerCard.maxWidth,
  bubbleMax: userBubble.maxWidth,
  // Null keeps the toast at the column width, as on iPhone.
  toastMax: null as number | null,
  // The + panel fills the composer column on compact and keeps the iPhone's width at its leading edge on regular.
  attachPanelMax: undefined as number | undefined,
  // The Duo's side column starts under the clock and, closed, the camera.
  railControlsTop: 186,
  // Read only on regular width; compact draws the drawer at drawerRatio of the content area.
  sidebarWidth: 320,
  drawerRatio: drawer.widthRatio,
  // How far the iPhone composer card reaches past the 16 margin: it sits 12 from the edge, as drawn. Regular width lines
  // it up on the column; the thread's text sits on the column everywhere.
  composerBleed: 4,
};
const regular = { ...compact, margin: 20, onboardingColumnMax: 540, bubbleMax: 480, toastMax: 420, attachPanelMax: size.phoneCard, railControlsTop: 136, composerBleed: 0 };
// The Mac window (design/v2/mac.css).
const mac = {
  ...regular,
  columnMax: 640,
  onboardingColumnMax: 440,
  bubbleMax: 460,
  toastMax: 480,
  sidebarWidth: 240,
};

// The Mac's reading column at its largest text.
export const macColumnWidest = 820;

// Values that change with the size class, resolved by useLayoutMetrics().
export const layoutMetrics = { compact, regular, mac } as const;
export type LayoutMetrics = (typeof layoutMetrics)[keyof typeof layoutMetrics];

// The Duo's trailing rail: the clock, the battery and (closed) the camera fill its top, and the controls stack under them.
export const railMetrics = {
  topInset: 16,
  controlsGap: 12,
  // Kept free at the rail's outer edge, which brings the controls under the clock and the camera.
  trailing: 12,
} as const;

// Model modal tiers by the window's short side, the largest tier that fits wins; height is min(height, H - heightInset).
export const presentationSize = {
  regular: {
    modalTiers: [
      { minShortSide: 0, width: 560, height: 760, heightInset: 96 },
      { minShortSide: 744, width: 600, height: 760, heightInset: 112 },
      { minShortSide: 1032, width: 620, height: 780, heightInset: 128 },
    ],
    formSheet: { width: 540, height: 620, heightInset: 48 },
    modalRadius: radius.sheet,
  },
  mac: {
    modalTiers: [{ minShortSide: 0, width: 480, height: 560, heightInset: 96 }],
    formSheet: { width: 416, height: 477, heightInset: 48 },
    modalRadius: 12,
  },
  // Folded, the modal fills its half less this margin (book) or rests on the base inside these insets (tabletop).
  foldMargin: 24,
  tabletopSheet: { side: 12, top: 8, bottom: 12 },
  // A form sheet's bar buttons sit this far from its sides.
  navSidePad: 14,
} as const;
