// A page's nav row: leading, centred title, trailing. Beside the Duo's rail the back orb moves into the rail, where the
// chat's own controls are; a trailing action carries text, so it stays on the title's row.

import React, { type ReactNode } from "react";
import { View } from "react-native";
import { Heading } from "@/components/ui/Heading";
import { componentLayout, zLayer } from "@/lib/design/tokens";
import { railMetrics } from "@/lib/design/tokens/layout";
import { useDevice } from "@/lib/device/DeviceProvider";

const HEADER = componentLayout.floatingHeader;

export interface ScrollPageNavProps {
  leading?: ReactNode;
  title?: string;
  trailing?: ReactNode;
}

// design: 10-outer.duo.html#Outer · Settings · top
export function ScrollPageNav({ leading, title, trailing }: ScrollPageNavProps): React.ReactElement {
  const { insets, bar, sizeClass } = useDevice();
  const heading =
    title !== undefined ? (
      <Heading cap="navTitle" numberOfLines={1}>
        {title}
      </Heading>
    ) : null;
  const row = {
    top: insets.top,
    left: HEADER.sidePad,
    right: HEADER.sidePad + bar.railWidth,
    height: HEADER.orbHeight,
    zIndex: zLayer.header,
  };
  if (bar.placement === "rail") {
    return (
      <>
        <View pointerEvents="none" className="absolute items-center justify-center" style={row}>
          {heading}
        </View>
        <View pointerEvents="box-none" className="absolute items-end justify-center" style={row}>
          {trailing}
        </View>
        <View
          pointerEvents="box-none"
          className="absolute items-center"
          style={{
            top: railMetrics.controlsTop[sizeClass],
            right: railMetrics.trailing,
            width: bar.railWidth - railMetrics.trailing,
            zIndex: zLayer.header,
          }}
        >
          {leading}
        </View>
      </>
    );
  }
  return (
    <View pointerEvents="box-none" className="absolute flex-row items-center justify-between" style={row}>
      {/* The card's first page has no back orb: an empty slot keeps its title centred. */}
      {leading ?? <View style={{ width: HEADER.orbHeight }} />}
      {heading}
      <View className="items-end justify-center" style={{ minWidth: HEADER.orbHeight, height: HEADER.orbHeight }}>
        {trailing}
      </View>
    </View>
  );
}
