// One per window: reads the window, the safe area and the idiom once and hands every view the resolved layout.

import React from "react";
import { useWindowDimensions } from "react-native";
import { useSafeAreaFrame, useSafeAreaInsets } from "react-native-safe-area-context";
import { sheetPrimitive } from "@/lib/design/tokens/components/surfaces";
import type { LayoutMetrics } from "@/lib/design/tokens/layout";
import { currentIdiom, isMac } from "@/lib/device/idiom";
import { isIOS } from "@/lib/device/platform";
import { resolveLayout } from "@/lib/device/resolveLayout";
import { announceTextScale } from "@/lib/device/textScale";
import type { LayoutInput, LayoutSpec, Size, SystemSidebar } from "@/lib/device/types";
import { FLAT_POSE, poseForFold, useWindowControlsTop, useWindowFold } from "@/lib/device/windowFold";

const DeviceContext = React.createContext<LayoutSpec | null>(null);
const IDIOM = currentIdiom();

// React Native keeps one size for the app, the last window's: on the Mac, Settings would lay out the chats at its own.
const useWindowSize: () => Size = isMac() ? useSafeAreaFrame : useWindowDimensions;

interface DeviceProviderProps {
  children: React.ReactNode;
  isSidebarHidden?: boolean;
  systemSidebar?: SystemSidebar | null;
  textScale?: number;
}

export function DeviceProvider({
  children,
  isSidebarHidden = false,
  systemSidebar = null,
  textScale = 1,
}: DeviceProviderProps): React.ReactElement {
  const { width, height } = useWindowSize();
  const { fontScale } = useWindowDimensions();
  React.useEffect(announceTextScale, [fontScale]);
  const { top, right, bottom, left } = useSafeAreaInsets();
  const fold = useWindowFold();
  const controlsTop = useWindowControlsTop();
  const spec = React.useMemo(
    () =>
      resolveLayout({
        window: { width, height },
        insets: { top, right, bottom, left },
        idiom: IDIOM,
        sizeClass: null,
        pose: poseForFold(fold),
        controlsTop,
        // The Duo's system bar takes the trailing side alone; a phone on its side is inset on both, or is an Android.
        rail: isIOS() && IDIOM === "phone" && right > left ? right : 0,
        // TODO(device): pointer and hardware keyboard wait for native signals; nothing reads them yet.
        hasPointer: false,
        hasHardwareKeyboard: false,
        isSidebarHidden,
        systemSidebar,
        textScale,
      }),
    [width, height, top, right, bottom, left, fold, controlsTop, isSidebarHidden, systemSidebar, textScale],
  );
  return (
    <DeviceContext.Provider value={spec}>{children}</DeviceContext.Provider>
  );
}

interface SimulatedDeviceProviderProps {
  input: LayoutInput;
  children: React.ReactNode;
}

// Lays its subtree out as another device, so a dev preview can draw an iPad, Duo or Mac frame on any simulator.
export function SimulatedDeviceProvider({
  input,
  children,
}: SimulatedDeviceProviderProps): React.ReactElement {
  const spec = React.useMemo(() => resolveLayout(input), [input]);
  return (
    <DeviceContext.Provider value={spec}>{children}</DeviceContext.Provider>
  );
}

// The inside of a card is a display of its own: no status bar, rail, fold or home indicator, only the card's head room.
// Its width is compact, as UIKit makes a form sheet's; the side margin stays the window's, as the frames draw it.
export function resolveCard(spec: LayoutSpec, card: Size): LayoutSpec {
  return {
    ...resolveLayout({
      window: { width: card.width, height: card.height },
      insets: { top: sheetPrimitive.headTop, right: 0, bottom: 0, left: 0 },
      idiom: spec.idiom,
      sizeClass: "compact",
      pose: FLAT_POSE,
      controlsTop: 0,
      rail: 0,
      hasPointer: spec.hasPointer,
      hasHardwareKeyboard: spec.hasHardwareKeyboard,
      isSidebarHidden: false,
    }),
    margin: spec.margin,
  };
}

interface CardDeviceProviderProps {
  // Null when the content fills the window: it keeps the window's model, and its place in the tree.
  card: Size | null;
  children: React.ReactNode;
}

export function CardDeviceProvider({
  card,
  children,
}: CardDeviceProviderProps): React.ReactElement {
  const spec = useDevice();
  const value = React.useMemo(
    () => (card === null ? spec : resolveCard(spec, card)),
    [spec, card],
  );
  return (
    <DeviceContext.Provider value={value}>{children}</DeviceContext.Provider>
  );
}

export function useDevice(): LayoutSpec {
  const spec = React.useContext(DeviceContext);
  if (spec === null)
    throw new Error("useDevice must be used inside <DeviceProvider>");
  return spec;
}

export function useLayoutMetrics(): LayoutMetrics {
  return useDevice().metrics;
}
