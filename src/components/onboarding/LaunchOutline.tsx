// The launch screen: Home's header and composer as bare outlines, no logo. It stands in while the chat database opens
// and while the sign-in check runs, so the app appears to fill in rather than switch screens.

import React from "react";
import { View } from "react-native";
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
  const { regions, window } = useDevice();
  // The same regions ChatScreen places Home by, so the outline hands off to Home without a jump.
  const composerBottom = window.height - (regions.composer.y + regions.composer.height);
  // The header outline is the resting glass orb with no blur (nothing scrolls under it yet); this paints before
  // ThemeProvider, so GlassOrb itself cannot.
  const shape = glassRestingStyle(mode);
  const card = {
    backgroundColor: colors.card,
    borderColor: colors.separator,
    borderWidth: componentLayout.listSection.stroke,
    boxShadow: boxShadow.composerCard,
  };
  return (
    <View className="flex-1" style={{ backgroundColor: colors.background }}>
      <View
        className="absolute flex-row items-center justify-between"
        style={{
          top: regions.reading.y + HEADER.topGap,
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
        className="absolute"
        style={[
          card,
          {
            left: CARD.sidePad,
            right: CARD.sidePad,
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
