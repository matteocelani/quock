// The card at the top of the cloud list: the model in use (or the default), its maker, its line and a chip per fact.

import React from "react";
import Brain from "lucide-react-native/icons/brain";
import Eye from "lucide-react-native/icons/eye";
import Ruler from "lucide-react-native/icons/ruler";
import { type LucideIcon } from "lucide-react-native";
import { Section } from "@/components/patterns/Section";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Stack } from "@/components/ui/Stack";
import { Text } from "@/components/ui/Text";
import { ProviderLogo } from "@/components/models/ProviderLogo";
import { UsageMeter } from "@/components/models/UsageMeter";
import { useSheetMetrics } from "@/components/models/sheetMetrics";
import { componentLayout } from "@/lib/design/tokens";
import { useTextScale } from "@/lib/device/textScale";
import { modelDescription, usageLabel } from "@/modules/models/lib/catalog";
import { formatContext, type CloudEntry } from "@/modules/models/lib/cloudList";

const MP = componentLayout.modelPicker;

interface FactChipProps {
  icon?: LucideIcon;
  tier?: CloudEntry["usage"];
  label: string;
}
function FactChip({ icon, tier, label }: FactChipProps): React.ReactElement {
  const m = useSheetMetrics();
  const { isLarge } = useTextScale();
  return (
    <HStack
      gap={m.capabilityGap}
      className="rounded-full bg-fill-tertiary"
      style={{ minHeight: m.capabilityHeight, paddingHorizontal: m.capabilityPadX }}
    >
      {icon ? <Icon icon={icon} size={m.capabilityIcon} stroke="heavy" /> : null}
      {tier ? <UsageMeter tier={tier} size={isLarge ? "large" : "regular"} /> : null}
      <Text variant="footnote" weight="semibold" style={isLarge ? undefined : { letterSpacing: MP.capabilityTracking }}>
        {label}
      </Text>
    </HStack>
  );
}

interface InUseCardProps {
  entry: CloudEntry;
  // "In use" in a chat's picker; "Default" when the picker edits the default model.
  label: string;
}
export function InUseCard({ entry, label }: InUseCardProps): React.ReactElement {
  const m = useSheetMetrics();
  const description = modelDescription(entry.model.name) ?? entry.model.description;
  const provider = entry.provider?.label;
  const name = entry.tag ? `${entry.family}:${entry.tag}` : entry.family;
  return (
    <Section isRaised hasSeparators={false} testID="model-in-use">
      {/* The frame sets the card's content a stroke lower than Section's rows start. */}
      <Stack
        gap={m.inUseGap}
        style={{
          paddingHorizontal: m.inUsePad,
          paddingTop: m.inUsePad + componentLayout.listSection.stroke,
          paddingBottom: m.inUsePad - componentLayout.listSection.stroke,
        }}
      >
        <HStack gap={MP.inUse.logoGap} accessible accessibilityRole="header">
          <ProviderLogo provider={entry.provider} size="xl" />
          <Stack gap={MP.inUse.textGap} className="flex-1">
            <Text variant="caption1" weight="semibold" tone="muted" style={{ letterSpacing: MP.inUse.labelTracking }}>
              {provider ? `${label} · ${provider}`.toUpperCase() : label.toUpperCase()}
            </Text>
            <Text variant="title2" weight="bold" style={{ letterSpacing: MP.inUse.titleTracking }}>
              {name}
            </Text>
          </Stack>
        </HStack>
        {description ? (
          <Text variant="subhead" tone="muted">
            {description}
          </Text>
        ) : null}
        <HStack isWrapping align="stretch" gap={m.capabilityRowGap} style={{ marginTop: MP.inUse.chipsTop }}>
          {entry.hasVision ? <FactChip icon={Eye} label="Sees images" /> : null}
          {entry.isThinking ? <FactChip icon={Brain} label="Thinking" /> : null}
          {entry.context !== null ? <FactChip icon={Ruler} label={`${formatContext(entry.context)} context`} /> : null}
          {entry.usage !== null ? <FactChip tier={entry.usage} label={usageLabel(entry.usage)} /> : null}
        </HStack>
      </Stack>
    </Section>
  );
}
