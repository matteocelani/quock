// The launch screen: Home's header and composer as bare outlines, no logo. It stands in while the chat database opens
// and while the sign-in check runs, so the app appears to fill in rather than switch screens.

import clsx from "clsx";
import React from "react";
import { View } from "react-native";
import { RailControls } from "@/components/layout/RailControls";
import { glassRestingStyle } from "@/components/ui/glassResting";
import { useDevice } from "@/lib/device/DeviceProvider";
import { boxShadow, componentLayout } from "@/lib/design/tokens";
import {
  useResolvedTheme,
  useResolvedThemeColors,
} from "@/lib/theme/ThemeContext";

const HEADER = componentLayout.floatingHeader;
const CARD = componentLayout.composerCard;
const OUTLINE = componentLayout.launchOutline;

export interface LaunchOutlineProps {
  /** Centred over the outline; the sign-in check passes its spinner here once it runs long. */
  children?: React.ReactNode;
}

// design: 05-onboarding.html#Onboarding · launch
export function LaunchOutline({
  children,
}: LaunchOutlineProps): React.ReactElement {
  const colors = useResolvedThemeColors();
  const mode = useResolvedTheme();
  const { bar, column, margin, metrics, pane, regions, sidebar, window } = useDevice();
  // The same regions ChatScreen places Home by, so the outline hands off to Home without a jump.
  const composerBottom = window.height - (regions.composer.y + regions.composer.height);
  const cardWidth = column.width + metrics.composerBleed * 2;
  const isRail = bar.placement === "rail";
  // The header outline is the resting glass orb with no blur (nothing scrolls under it yet); this paints before
  // ThemeProvider, so GlassOrb itself cannot.
  const shape = glassRestingStyle(mode);
  const card = {
    backgroundColor: colors.card,
    borderColor: colors.separator,
    borderWidth: componentLayout.listSection.stroke,
    boxShadow: boxShadow.composerCard,
  };
  const orb = <View className="rounded-full" style={[shape, { width: HEADER.orbHeight, height: HEADER.orbHeight }]} />;
  const chatsOrb = bar.leading === "none" ? null : orb;
  return (
    <View className="flex-1" style={{ backgroundColor: colors.background }}>
      {/* A sidebar beside the page is there from the start, as the app draws it. */}
      {pane.x > 0 ? (
        <View
          className="absolute inset-y-0 left-0"
          style={{
            width: sidebar.width,
            backgroundColor: colors.surfaceRaised,
            borderRightWidth: componentLayout.listSection.stroke,
            borderRightColor: colors.separator,
          }}
        />
      ) : null}
      <View
        className={clsx("absolute flex-row items-center", isRail ? "justify-center" : "justify-between")}
        style={{
          top: regions.reading.y + HEADER.topGap,
          left: pane.x + margin,
          right: window.width - pane.x - pane.width + margin,
        }}
      >
        {isRail ? null : <View style={{ width: HEADER.actionsWidth }}>{chatsOrb}</View>}
        <View className="rounded-full" style={[shape, { width: OUTLINE.pillWidth, height: HEADER.orbHeight }]} />
        {/* Home opens as a new chat, so its trailing control is the profile orb, not More | New chat. */}
        {isRail ? null : (
          <View className="items-end" style={{ width: HEADER.actionsWidth }}>
            {orb}
          </View>
        )}
      </View>
      {isRail ? (
        <RailControls>
          {chatsOrb}
          {orb}
        </RailControls>
      ) : null}
      <View
        className="absolute"
        style={[
          card,
          {
            left: column.x - metrics.composerBleed,
            width: cardWidth,
            bottom: composerBottom + OUTLINE.cardBottomGap,
            height: OUTLINE.cardHeight,
            borderRadius: CARD.radius,
          },
        ]}
      />
      <View className="absolute inset-0 items-center justify-center">
        {children}
      </View>
    </View>
  );
}
