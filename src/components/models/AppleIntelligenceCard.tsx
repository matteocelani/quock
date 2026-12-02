// The picker's Apple Intelligence card, first in the Local tab. One card, four states as the design draws them: ready
// (tap to use, a check once chosen), turned off in Settings, not on this iPhone, and iOS still fetching its model.

import React from "react";
import { Linking, StyleSheet, Text, View } from "react-native";
import ArrowUpRight from "lucide-react-native/icons/arrow-up-right";
import Check from "lucide-react-native/icons/check";
import Sparkles from "lucide-react-native/icons/sparkles";
import { Pressable } from "@/components/ui/Pressable";
import { Spinner } from "@/components/ui/Spinner";
import { HAIRLINE_ROOM } from "@/components/models/ModelRows";
import { componentLayout, iconSize, strokeWidth } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import type { AppleIntelligenceState } from "@/lib/onDevice/appleIntelligence";

const LOGO_SIZE = 36;
const LOGO_RADIUS = 11;
const CHECK_SIZE = 20;

export interface AppleIntelligenceCardProps {
  state: AppleIntelligenceState;
  isSelected: boolean;
  onUse: () => void;
  // Defaults to opening this app's page in Settings, the closest iOS lets an app get to Apple Intelligence.
  onOpenSettings?: () => void;
}

export function AppleIntelligenceCard({
  state,
  isSelected,
  onUse,
  onOpenSettings = (): void => void Linking.openSettings(),
}: AppleIntelligenceCardProps): React.ReactElement {
  const colors = useThemeColors();
  const isReady = state === "available";
  const isLive = isReady || state === "preparing";
  const body = (
    <View
      className="bg-surface-raised-card"
      style={{
        borderRadius: componentLayout.modelPicker.cardRadius,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.separator,
        paddingHorizontal: 14 + HAIRLINE_ROOM,
        paddingVertical: 12 + HAIRLINE_ROOM,
        gap: 10,
      }}
      testID="model-apple-intelligence"
    >
      <View className="flex-row items-center" style={{ gap: 12 }}>
        <View
          className="items-center justify-center bg-surface-raised-tile"
          style={{
            width: LOGO_SIZE,
            height: LOGO_SIZE,
            borderRadius: LOGO_RADIUS,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.separator,
          }}
        >
          <Sparkles
            size={iconSize.xl}
            color={isLive ? colors.indigo : colors.labelTertiary}
            strokeWidth={strokeWidth.bold}
          />
        </View>
        <View className="flex-1" style={{ gap: 1 }}>
          <Text
            className={
              isLive
                ? "font-sans font-semibold text-headline text-foreground"
                : "font-sans font-semibold text-headline text-label-secondary"
            }
          >
            Apple Intelligence
          </Text>
          {state === "off" ? (
            <Pressable
              onPress={onOpenSettings}
              accessibilityRole="link"
              accessibilityLabel="Turn On in Settings"
              testID="model-apple-intelligence-turn-on"
            >
              <View className="flex-row items-center" style={{ gap: 3 }}>
                <Text className="font-sans font-semibold text-footnote text-primary">
                  Turn On in Settings
                </Text>
                <ArrowUpRight
                  size={13}
                  color={colors.primary}
                  strokeWidth={strokeWidth.bold}
                />
              </View>
            </Pressable>
          ) : state === "preparing" ? (
            <View className="flex-row items-center" style={{ gap: 5 }}>
              <Spinner size={13} color={colors.labelSecondary} />
              <Text className="font-sans text-footnote text-label-secondary">
                Getting ready…
              </Text>
            </View>
          ) : (
            <Text className="font-sans text-footnote text-label-secondary">
              {isReady
                ? "Built into iOS · private, no download"
                : "Not available on this iPhone"}
            </Text>
          )}
        </View>
        {isSelected && isReady ? (
          <View style={{ width: CHECK_SIZE, alignItems: "flex-end" }}>
            <Check
              size={CHECK_SIZE}
              color={colors.primary}
              strokeWidth={2.6}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
  if (!isReady) return body;
  return (
    <Pressable
      onPress={onUse}
      accessibilityRole="button"
      accessibilityLabel="Apple Intelligence"
      accessibilityState={{ selected: isSelected }}
      testID="model-apple-intelligence-use"
    >
      {body}
    </Pressable>
  );
}
