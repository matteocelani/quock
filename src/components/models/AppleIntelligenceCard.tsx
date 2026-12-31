// The picker's Apple Intelligence card, first in the Local tab. One card, four states as the design draws them: ready
// (tap to use, a check once chosen), turned off in Settings, not on this iPhone, and iOS still fetching its model.

// design: 30-model.html#Model · Apple Intelligence selected
// design: 30-model.html#Model · Apple Intelligence off
// design: 30-model.html#Model · Apple Intelligence not available
// design: 30-model.html#Model · Apple Intelligence getting ready

import React from "react";
import { Linking, View } from "react-native";
import ArrowUpRight from "lucide-react-native/icons/arrow-up-right";
import Check from "lucide-react-native/icons/check";
import Sparkles from "lucide-react-native/icons/sparkles";
import { Row } from "@/components/patterns/Row";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/components/ui/Link";
import { Spinner } from "@/components/ui/Spinner";
import { Text } from "@/components/ui/Text";
import { useSheetMetrics } from "@/lib/design/sheetMetrics";
import { ProviderLogo } from "@/components/models/ProviderLogo";
import { componentLayout } from "@/lib/design/tokens";
import { deviceNoun } from "@/lib/device/idiom";
import { settingsFailedToast } from "@/lib/hooks/systemToasts";
import { useToast } from "@/lib/hooks/useToast";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { APPLE_INTELLIGENCE_LABEL, type AppleIntelligenceState } from "@/lib/onDevice/appleIntelligence";

const MP = componentLayout.modelPicker;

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
  notEligible: `Not available on this ${deviceNoun()}`,
  preparing: "Getting ready…",
};

export function AppleIntelligenceCard({
  state,
  isSelected,
  onUse,
  onOpenSettings,
}: AppleIntelligenceCardProps): React.ReactElement {
  const colors = useThemeColors();
  const toast = useToast();
  const openSettings =
    onOpenSettings ??
    ((): void => {
      Linking.openSettings().catch((err: unknown) => {
        console.warn("AppleIntelligenceCard: could not open Settings", err);
        toast(settingsFailedToast());
      });
    });
  const isReady = state === "available";
  const isLive = isReady || state === "preparing";
  const m = useSheetMetrics();
  const spoken = `${APPLE_INTELLIGENCE_LABEL}, ${SUBTITLE[state]}`;
  const card = (
    <View testID="model-apple-intelligence">
      <Row
        preset="card"
        leading={
          <ProviderLogo provider={null} size="md">
            <Icon icon={Sparkles} size="xl" color={isLive ? colors.indigo : colors.labelTertiary} />
          </ProviderLogo>
        }
        label={APPLE_INTELLIGENCE_LABEL}
        tone={isLive ? "default" : "muted"}
        subtitle={SUBTITLE[state]}
        subtitleLines={2}
        subtitleNode={
          state === "off" ? (
            <Link icon={ArrowUpRight} accessibilityRole="link" onPress={openSettings} testID="model-apple-intelligence-turn-on">
              {SUBTITLE.off}
            </Link>
          ) : state === "preparing" ? (
            <HStack style={{ gap: MP.spinnerGap }}>
              <Spinner size={m.chipGlyph} color={colors.labelSecondary} />
              <Text variant="footnote" tone="muted">
                {SUBTITLE.preparing}
              </Text>
            </HStack>
          ) : undefined
        }
        trailing={isSelected && isReady ? <Icon icon={Check} size="xl" tone="accent" stroke="strong" /> : undefined}
        onPress={isReady ? onUse : undefined}
        isSelected={isReady ? isSelected : undefined}
        accessibilityLabel={spoken}
        testID={isReady ? "model-apple-intelligence-use" : undefined}
      />
    </View>
  );
  // Not pickable, but still read as one thing: its name and why ("Turn On in Settings" stays its own link).
  if (isReady || state === "off") return card;
  return (
    <View accessible accessibilityLabel={spoken} accessibilityState={{ disabled: true }}>
      {card}
    </View>
  );
}
