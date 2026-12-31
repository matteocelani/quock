// The Duo's side column for a page's bar buttons: they stack in the trailing rail, under the clock and the camera.

import React from "react";
import { View } from "react-native";
import { railMetrics } from "@/lib/design/tokens/layout";
import { zLayer } from "@/lib/design/tokens";
import { useDevice } from "@/lib/device/DeviceProvider";

export interface RailControlsProps {
  // Drawn inside a bar that ends where the rail starts, rather than in a view as wide as the window.
  isBesideBar?: boolean;
  children: React.ReactNode;
}

export function RailControls({ isBesideBar = false, children }: RailControlsProps): React.ReactElement {
  const { bar, sizeClass } = useDevice();
  return (
    <View
      pointerEvents="box-none"
      className="absolute items-center"
      style={{
        top: railMetrics.controlsTop[sizeClass],
        right: railMetrics.trailing - (isBesideBar ? bar.railWidth : 0),
        width: bar.railWidth - railMetrics.trailing,
        gap: railMetrics.controlsGap,
        zIndex: zLayer.header,
      }}
    >
      {children}
    </View>
  );
}
