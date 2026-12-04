// The picker's Apple Intelligence card, first in the Local tab. One card, four states as the design draws them: ready
// (tap to use, a check once chosen), turned off in Settings, not on this iPhone, and iOS still fetching its model.

// design: 30-model.html#Model · Apple Intelligence selected
// design: 30-model.html#Model · Apple Intelligence off
// design: 30-model.html#Model · Apple Intelligence not available
// design: 30-model.html#Model · Apple Intelligence getting ready

import React from "react";
import { Linking, StyleSheet, Text, View } from "react-native";
import ArrowUpRight from "lucide-react-native/icons/arrow-up-right";
import Check from "lucide-react-native/icons/check";
import Sparkles from "lucide-react-native/icons/sparkles";
import { Pressable } from "@/components/ui/Pressable";
import { Spinner } from "@/components/ui/Spinner";
import { cardPadding, useSheetMetrics } from "@/components/models/ModelRows";
import { ProviderLogo } from "@/components/models/ProviderLogo";
import { componentLayout, iconSize, strokeWidth } from "@/lib/design/tokens";
import { useIsLargeText } from "@/lib/hooks/useIsLargeText";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { APPLE_INTELLIGENCE_LABEL, type AppleIntelligenceState } from "@/lib/onDevice/appleIntelligence";
import { DEVICE_NOUN } from "@/modules/models/lib/localModels";

const MP = componentLayout.modelPicker;
const CARD = MP.familyCard;

export interface AppleIntelligenceCardProps {
  state: AppleIntelligenceState;
  isSelected: boolean;
  onUse: () => void;
  // Defaults to opening this app's page in Settings, the closest iOS lets an app get to Apple Intelligence.
  onOpenSettings?: () => void;
}

const SUBTITLE: Record<AppleIntelligenceState, string> = {
  available: "Built into iOS · private, no download",
  off: "Turn On in Settings",
  notEligible: `Not available on this ${DEVICE_NOUN}`,
  preparing: "Getting ready…",
};

export function AppleIntelligenceCard({
  state,
  isSelected,
  onUse,
  onOpenSettings = (): void => void Linking.openSettings(),
}: AppleIntelligenceCardProps): React.ReactElement {
  const colors = useThemeColors();
  const isReady = state === "available";
  const isLive = isReady || state === "preparing";
  const isLarge = useIsLargeText();
  const m = useSheetMetrics();
  const body = (
    <View
      className="bg-surface-raised-card"
      style={{
        borderRadius: MP.cardRadius,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.separator,
        ...cardPadding(CARD.padTop, CARD.padX, CARD.padTop),
      }}
      testID="model-apple-intelligence"
    >
      <View className={isLarge ? "flex-row items-start" : "flex-row items-center"} style={{ gap: CARD.headGap }}>
        <ProviderLogo provider={null} size="md">
          <Sparkles size={iconSize.xl} color={isLive ? colors.indigo : colors.labelTertiary} strokeWidth={strokeWidth.bold} />
        </ProviderLogo>
        <View className="flex-1" style={{ gap: CARD.lineGap }}>
          <Text
            className={
              isLive
                ? "font-sans font-semibold text-headline text-foreground"
                : "font-sans font-semibold text-headline text-label-secondary"
            }
          >
            {APPLE_INTELLIGENCE_LABEL}
          </Text>
          {state === "off" ? (
            <Pressable
              onPress={onOpenSettings}
              accessibilityRole="link"
              accessibilityLabel={SUBTITLE.off}
              testID="model-apple-intelligence-turn-on"
            >
              <View className="flex-row items-center" style={{ gap: MP.linkGlyphGap }}>
                <Text className="font-sans font-semibold text-footnote text-primary">{SUBTITLE.off}</Text>
                <ArrowUpRight size={m.chipGlyph} color={colors.primary} strokeWidth={strokeWidth.max} />
              </View>
            </Pressable>
          ) : state === "preparing" ? (
            <View className="flex-row items-center" style={{ gap: MP.spinnerGap }}>
              <Spinner size={m.chipGlyph} color={colors.labelSecondary} />
              <Text className="font-sans text-footnote text-label-secondary">{SUBTITLE.preparing}</Text>
            </View>
          ) : (
            <Text className="font-sans text-footnote text-label-secondary">{SUBTITLE[state]}</Text>
          )}
        </View>
        {isSelected && isReady ? <Check size={iconSize.xl} color={colors.primary} strokeWidth={strokeWidth.strong} /> : null}
      </View>
    </View>
  );
  if (!isReady) {
    // Not pickable, but still read as one thing: its name and why ("Turn On in Settings" stays its own link).
    return state === "off" ? (
      body
    ) : (
      <View accessible accessibilityLabel={`${APPLE_INTELLIGENCE_LABEL}, ${SUBTITLE[state]}`} accessibilityState={{ disabled: true }}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onUse}
      accessibilityRole="button"
      accessibilityLabel={`${APPLE_INTELLIGENCE_LABEL}, ${SUBTITLE.available}`}
      accessibilityState={{ selected: isSelected }}
      testID="model-apple-intelligence-use"
    >
      {body}
    </Pressable>
  );
}
