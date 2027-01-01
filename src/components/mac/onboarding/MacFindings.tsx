// The card of the first page: one row for each place a reply can come from, saying what Quock found there.

import React from "react";
import { View } from "react-native";
import Check from "lucide-react-native/icons/check";
import Cloud from "lucide-react-native/icons/cloud";
import Laptop from "lucide-react-native/icons/laptop";
import Sparkles from "lucide-react-native/icons/sparkles";
import { MacButton } from "@/components/mac/MacButton";
import type { Finding, FindingAction } from "@/components/mac/onboarding/findings";
import { useOpenSystemSettings } from "@/components/mac/useOpenSystemSettings";
import { HStack } from "@/components/ui/HStack";
import { Icon, type IconProps } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { Stack } from "@/components/ui/Stack";
import { Text } from "@/components/ui/Text";
import { macWindow } from "@/lib/design/tokens/components/mac";
import { macFinding } from "@/lib/design/tokens/components/macOnboarding";
import { explainOldOllama, explainRefusedOllama } from "@/lib/ollama/ollamaAlerts";
import { getOllama, openOllamaApp, recheckOllama } from "@/lib/ollama/ollamaApp";
import { useOllamaStore } from "@/lib/stores/ollama.store";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { useSignInDirectly } from "@/modules/auth/hooks/useSignInDirectly";

const GLYPHS: Record<Finding["id"], IconProps["icon"]> = { mac: Laptop, cloud: Cloud, apple: Sparkles };
// The Apple Intelligence & Siri pane of System Settings.
const APPLE_SETTINGS = "x-apple.systempreferences:com.apple.Siri-Settings.extension";

const ACTIONS: Record<Exclude<FindingAction, "signInDirectly" | "openAppleSettings">, () => void> = {
  openOllama: openOllamaApp,
  checkAgain: recheckOllama,
  getOllama,
  explainOld: explainOldOllama,
  explainRefused: explainRefusedOllama,
  askAccount: () => useOllamaStore.getState().requestAccountCheck(),
};

interface FindingRowProps {
  finding: Finding;
  isFirst: boolean;
}

function FindingRow({ finding, isFirst }: FindingRowProps): React.ReactElement {
  const colors = useThemeColors();
  const signInDirectly = useSignInDirectly();
  const openSystemSettings = useOpenSystemSettings();
  const actions: Record<FindingAction, () => void> = {
    ...ACTIONS,
    signInDirectly,
    openAppleSettings: () => openSystemSettings(APPLE_SETTINGS),
  };
  const { id, title, value, isReady = false, isBusy = false, action } = finding;
  return (
    <HStack style={{ height: macFinding.height, gap: macFinding.gap, marginHorizontal: macFinding.padX }}>
      {isFirst ? null : (
        <View className="absolute left-0 right-0 top-0 bg-separator" style={{ height: macWindow.hairline }} />
      )}
      <Icon icon={GLYPHS[id]} size={macFinding.glyph} stroke="medium" tone="muted" />
      <Stack
        className="flex-1"
        style={{ gap: macFinding.textGap }}
        accessible
        accessibilityLabel={[title, value, isReady ? "Ready" : null].filter((part) => part !== null).join(", ")}
        testID={`first-run-${id}`}
      >
        <Text variant="headline" numberOfLines={1}>
          {title}
        </Text>
        {/* A blank line keeps the title where it will be once there is something to say. */}
        <Text variant="callout" tone="muted" numberOfLines={1}>
          {value ?? " "}
        </Text>
      </Stack>
      {isReady ? <Icon icon={Check} size={macFinding.check} stroke="strong" color={colors.green} /> : null}
      {isBusy ? <Spinner size={macFinding.check} color={colors.labelSecondary} /> : null}
      {action !== undefined ? (
        <MacButton label={action.label} onPress={actions[action.id]} testID={`first-run-${id}-action`} />
      ) : null}
    </HStack>
  );
}

export interface MacFindingsProps {
  findings: readonly Finding[];
}

export function MacFindings({ findings }: MacFindingsProps): React.ReactElement {
  return (
    <View className="bg-mac-group" style={{ borderRadius: macFinding.radius }}>
      {findings.map((finding, index) => (
        <FindingRow key={finding.id} finding={finding} isFirst={index === 0} />
      ))}
    </View>
  );
}
