import type { LayoutInput } from "@/lib/device/types";
import { FLAT_POSE } from "@/lib/device/windowFold";

export interface DeviceFrame {
  // Starts with its DESIGN.md › Devices row; the test and check-ledger match on it.
  name: string;
  input: LayoutInput;
}

// Measured on the iOS 27.2 simulators; the Mac title bar is still the frames' placeholder.
const DUO_RAIL = 84;
const DUO_FOLD = { start: 455.5, size: 40 } as const;
const IPHONE_INSETS = { top: 62, right: 0, bottom: 34, left: 0 } as const;
const IPAD_INSETS = { top: 32, right: 0, bottom: 20, left: 0 } as const;
// Closed or open landscape: the system bar takes the trailing side, so nothing is kept clear at the top.
const DUO_RAIL_INSETS = {
  top: 0,
  right: DUO_RAIL,
  bottom: 34,
  left: 0,
} as const;
const DUO_PORTRAIT_INSETS = { top: 82, right: 0, bottom: 34, left: 0 } as const;
const MAC_INSETS = { top: 52, right: 0, bottom: 0, left: 0 } as const;

const BASE = {
  sizeClass: null,
  pose: FLAT_POSE,
  controlsTop: 0,
  rail: 0,
  hasPointer: false,
  hasHardwareKeyboard: false,
  isSidebarHidden: false,
} as const;

// One row per device and orientation the frames draw; the resolveLayout test and the device previews read it.
export const DEVICES: readonly DeviceFrame[] = [
  {
    name: "iPhone 17 / 18 Pro",
    input: {
      ...BASE,
      window: { width: 402, height: 874 },
      insets: IPHONE_INSETS,
      idiom: "phone",
    },
  },
  {
    name: "iPhone Pro Max",
    input: {
      ...BASE,
      window: { width: 440, height: 956 },
      insets: IPHONE_INSETS,
      idiom: "phone",
    },
  },
  {
    name: "Duo, closed (outer)",
    input: {
      ...BASE,
      window: { width: 466, height: 678 },
      insets: DUO_RAIL_INSETS,
      idiom: "phone",
      rail: DUO_RAIL,
    },
  },
  {
    name: "Duo, open landscape",
    input: {
      ...BASE,
      window: { width: 951, height: 669 },
      insets: DUO_RAIL_INSETS,
      idiom: "phone",
      rail: DUO_RAIL,
    },
  },
  {
    name: "Duo, open landscape: book",
    input: {
      ...BASE,
      window: { width: 951, height: 669 },
      insets: DUO_RAIL_INSETS,
      idiom: "phone",
      rail: DUO_RAIL,
      pose: {
        kind: "book",
        fold: { x: DUO_FOLD.start, y: 0, width: DUO_FOLD.size, height: 669 },
      },
    },
  },
  {
    name: "Duo, open portrait",
    input: {
      ...BASE,
      window: { width: 669, height: 951 },
      insets: DUO_PORTRAIT_INSETS,
      idiom: "phone",
    },
  },
  {
    name: "Duo, open portrait: tabletop",
    input: {
      ...BASE,
      window: { width: 669, height: 951 },
      insets: DUO_PORTRAIT_INSETS,
      idiom: "phone",
      pose: {
        kind: "tabletop",
        fold: { x: 0, y: DUO_FOLD.start, width: 669, height: DUO_FOLD.size },
      },
    },
  },
  {
    name: "iPad mini portrait",
    input: {
      ...BASE,
      window: { width: 744, height: 1133 },
      insets: IPAD_INSETS,
      idiom: "pad",
    },
  },
  {
    name: "iPad mini landscape",
    input: {
      ...BASE,
      window: { width: 1133, height: 744 },
      insets: IPAD_INSETS,
      idiom: "pad",
    },
  },
  {
    name: 'iPad Pro 11" portrait',
    input: {
      ...BASE,
      window: { width: 834, height: 1210 },
      insets: IPAD_INSETS,
      idiom: "pad",
    },
  },
  {
    name: 'iPad Pro 11" landscape',
    input: {
      ...BASE,
      window: { width: 1210, height: 834 },
      insets: IPAD_INSETS,
      idiom: "pad",
    },
  },
  {
    name: 'iPad Pro 13" portrait',
    input: {
      ...BASE,
      window: { width: 1032, height: 1376 },
      insets: IPAD_INSETS,
      idiom: "pad",
    },
  },
  {
    name: 'iPad Pro 13" landscape',
    input: {
      ...BASE,
      window: { width: 1376, height: 1032 },
      insets: IPAD_INSETS,
      idiom: "pad",
    },
  },
  {
    name: "Mac window",
    input: {
      ...BASE,
      window: { width: 1280, height: 800 },
      insets: MAC_INSETS,
      idiom: "mac",
    },
  },
];
