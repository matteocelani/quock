// The model sheet's toggle chips (.q-filter-chip): the cloud list's filters, and "Fits this iPhone" in Get More Models.

import React from "react";
import { ScrollView } from "react-native";
import Check from "lucide-react-native/icons/check";
import Eye from "lucide-react-native/icons/eye";
import Ruler from "lucide-react-native/icons/ruler";
import { type LucideIcon } from "lucide-react-native";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Pressable } from "@/components/ui/Pressable";
import { Text } from "@/components/ui/Text";
import { UsageMeter } from "@/components/models/UsageMeter";
import { useSheetMetrics } from "@/components/models/sheetMetrics";
import { componentLayout } from "@/lib/design/tokens";
import { useTextScale } from "@/lib/device/textScale";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { CLOUD_FILTERS, LOWER_USAGE_MAX_TIER, type CloudFilter } from "@/modules/models/lib/cloudList";

const MP = componentLayout.modelPicker;

const FILTER_LABELS: Record<CloudFilter, string> = {
  vision: "Sees images",
  context: "1M context",
  usage: "Lower usage",
};
export function filterLabel(filter: CloudFilter): string {
  return FILTER_LABELS[filter];
}

interface FilterChipProps {
  label: string;
  // The glyph while off; a chip that is on always shows a check.
  icon?: LucideIcon;
  leading?: React.ReactNode;
  count?: number;
  isOn: boolean;
  onPress: () => void;
  testID?: string;
}
export function FilterChip({ label, icon, leading, count, isOn, onPress, testID }: FilterChipProps): React.ReactElement {
  const colors = useThemeColors();
  const m = useSheetMetrics();
  const ink = isOn ? colors.primaryForeground : colors.foreground;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="switch"
      accessibilityState={{ checked: isOn }}
      accessibilityLabel={count === undefined ? label : `${label}, ${count}`}
      testID={testID}
      className="max-w-full"
    >
      <HStack
        gap={m.filterInnerGap}
        className={isOn ? "rounded-full bg-primary" : "rounded-full bg-fill-tertiary"}
        style={{ minHeight: m.filterHeight, paddingHorizontal: m.filterPadX }}
      >
        {isOn ? (
          <Icon icon={Check} size={m.filterIcon} color={ink} stroke="strong" />
        ) : (
          leading ?? (icon ? <Icon icon={icon} size={m.filterIcon} color={ink} stroke="heavy" /> : null)
        )}
        {/* A wrapped row gives each chip at most the sheet's width: past it the label wraps inside the capsule. */}
        <Text variant="subhead" weight="medium" className="shrink" style={{ color: ink }}>
          {label}
        </Text>
        {count !== undefined ? (
          <Text
            variant="subhead"
            tone={isOn ? undefined : "muted"}
            style={isOn ? { color: colors.primaryForeground, opacity: MP.filterCountOnOpacity } : undefined}
          >
            {count}
          </Text>
        ) : null}
      </HStack>
    </Pressable>
  );
}

interface FilterRowProps {
  active: readonly CloudFilter[];
  counts: Record<CloudFilter, number>;
  onToggle: (filter: CloudFilter) => void;
}
// Chips that are on move to the leading edge, the rest follow; the row scrolls sideways and bleeds to the sheet edge.
// At accessibility sizes the chips wrap onto more lines instead (70-system behaviour spec).
export function FilterRow({ active, counts, onToggle }: FilterRowProps): React.ReactElement {
  const m = useSheetMetrics();
  const { isLarge } = useTextScale();
  const inset = componentLayout.listSection.insetX;
  const ordered = [...CLOUD_FILTERS.filter((f) => active.includes(f)), ...CLOUD_FILTERS.filter((f) => !active.includes(f))];
  const chips = ordered.map((f) => (
    <FilterChip
      key={f}
      label={FILTER_LABELS[f]}
      icon={f === "vision" ? Eye : Ruler}
      {...(f === "usage" ? { leading: <UsageMeter tier={LOWER_USAGE_MAX_TIER} /> } : {})}
      count={counts[f]}
      isOn={active.includes(f)}
      onPress={(): void => onToggle(f)}
      testID={`model-filter-${f}`}
    />
  ));
  if (isLarge) {
    return (
      <HStack isWrapping align="stretch" gap={m.filterGap}>
        {chips}
      </HStack>
    );
  }
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: -inset, flexGrow: 0 }}
      contentContainerStyle={{ paddingHorizontal: inset, gap: m.filterGap }}
    >
      {chips}
    </ScrollView>
  );
}
