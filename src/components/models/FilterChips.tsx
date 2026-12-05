// The model sheet's toggle chips (.q-filter-chip): the cloud list's filters, and "Fits this iPhone" in Get More Models.

import React from "react";
import { ScrollView } from "react-native";
import Eye from "lucide-react-native/icons/eye";
import Ruler from "lucide-react-native/icons/ruler";
import { Chip } from "@/components/patterns/Chip";
import { HStack } from "@/components/ui/HStack";
import { UsageMeter } from "@/components/models/UsageMeter";
import { useSheetMetrics } from "@/components/models/sheetMetrics";
import { componentLayout } from "@/lib/design/tokens";
import { useTextScale } from "@/lib/device/textScale";
import { CLOUD_FILTERS, LOWER_USAGE_MAX_TIER, type CloudFilter } from "@/modules/models/lib/cloudList";

const FILTER_LABELS: Record<CloudFilter, string> = {
  vision: "Sees images",
  context: "1M context",
  usage: "Lower usage",
};
export function filterLabel(filter: CloudFilter): string {
  return FILTER_LABELS[filter];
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
    <Chip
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
