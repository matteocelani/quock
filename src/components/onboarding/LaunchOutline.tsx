// The launch screen: Home's header and composer as bare outlines, no logo. It stands in while the chat database opens
// and while the sign-in check runs, so the app appears to fill in rather than switch screens.

import React from "react";
import { StyleSheet, View } from "react-native";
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
  const { insets } = useDevice();
  // The header outline is the resting glass orb with no blur (nothing scrolls under it yet); this paints before
  // ThemeProvider, so GlassOrb itself cannot.
  const glass = boxShadow.glass[mode];
  const shape = {
    backgroundColor: componentLayout.glassOrb.tint[mode].regular,
    boxShadow: `${glass.ring}, ${glass.highlight}`,
  };
  const card = {
    backgroundColor: colors.card,
    borderColor: colors.separator,
    borderWidth: componentLayout.listSection.stroke,
    boxShadow: boxShadow.composerCard,
  };
  return (
    <View className="flex-1" style={{ backgroundColor: colors.background }}>
      <View
        className="flex-row items-center justify-between"
        style={{
          position: "absolute",
          top: insets.top,
          left: HEADER.sidePad,
          right: HEADER.sidePad,
        }}
      >
        <View style={{ width: HEADER.actionsWidth }}>
          <View
            style={[
              shape,
              {
                width: HEADER.orbHeight,
                height: HEADER.orbHeight,
                borderRadius: HEADER.orbHeight,
              },
            ]}
          />
        </View>
        <View
          style={[
            shape,
            {
              width: OUTLINE.pillWidth,
              height: HEADER.orbHeight,
              borderRadius: HEADER.orbHeight,
            },
          ]}
        />
        {/* Home opens as a new chat, so its trailing control is the profile orb, not More | New chat. */}
        <View className="items-end" style={{ width: HEADER.actionsWidth }}>
          <View
            style={[
              shape,
              {
                width: HEADER.orbHeight,
                height: HEADER.orbHeight,
                borderRadius: HEADER.orbHeight,
              },
            ]}
          />
        </View>
      </View>
      <View
        style={[
          card,
          {
            position: "absolute",
            left: CARD.sidePad,
            right: CARD.sidePad,
            bottom: insets.bottom + OUTLINE.cardBottomGap,
            height: OUTLINE.cardHeight,
            borderRadius: CARD.radius,
          },
        ]}
      />
      <View
        className="items-center justify-center"
        style={StyleSheet.absoluteFill}
      >
        {children}
      </View>
    </View>
  );
}
