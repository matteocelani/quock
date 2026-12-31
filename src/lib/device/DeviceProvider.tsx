// One per window: reads the window, the safe area and the idiom once and hands every view the resolved layout.

import React from "react";
import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { LayoutMetrics } from "@/lib/design/tokens/layout";
import { currentIdiom } from "@/lib/device/idiom";
import { resolveLayout } from "@/lib/device/resolveLayout";
import type { LayoutInput, LayoutSpec } from "@/lib/device/types";
import { poseForFold, useWindowFold } from "@/lib/device/windowFold";

const DeviceContext = React.createContext<LayoutSpec | null>(null);
const IDIOM = currentIdiom();

interface DeviceProviderProps {
  children: React.ReactNode;
  isSidebarHidden?: boolean;
}

export function DeviceProvider({
  children,
  isSidebarHidden = false,
}: DeviceProviderProps): React.ReactElement {
  const { width, height } = useWindowDimensions();
  const { top, right, bottom, left } = useSafeAreaInsets();
  const fold = useWindowFold();
  const spec = React.useMemo(
    () =>
      resolveLayout({
        window: { width, height },
        insets: { top, right, bottom, left },
        idiom: IDIOM,
        sizeClass: null,
        pose: poseForFold(fold),
        // An upright iPhone has no side inset, so one on a phone is the Duo's system bar.
        rail: IDIOM === "phone" ? right : 0,
        // TODO(device): pointer and hardware keyboard wait for native signals; nothing reads them yet.
        hasPointer: false,
        hasHardwareKeyboard: false,
        isSidebarHidden,
      }),
    [width, height, top, right, bottom, left, fold, isSidebarHidden],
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

export function useDevice(): LayoutSpec {
  const spec = React.useContext(DeviceContext);
  if (spec === null)
    throw new Error("useDevice must be used inside <DeviceProvider>");
  return spec;
}

export function useLayoutMetrics(): LayoutMetrics {
  return useDevice().metrics;
}
