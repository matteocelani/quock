// The cloud list's filters (.q-filter-row) and their labels; "Fits this iPhone" in Get More Models is a plain md Chip.

import React from "react";
import { Chip } from "@/components/patterns/Chip";
import { HStack } from "@/components/ui/HStack";
import { useSheetMetrics } from "@/lib/design/sheetMetrics";
import { CLOUD_FILTERS, type CloudFilter } from "@/modules/models/lib/cloudList";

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
// The three filters share the row in equal thirds, a label each, always in the same order: the row never scrolls and a
// chip turning on stays in its place. The count is the "N of M" line once one is on; VoiceOver still reads it here.
export function FilterRow({ active, counts, onToggle }: FilterRowProps): React.ReactElement {
  const m = useSheetMetrics();
  return (
    <HStack align="stretch" gap={m.filterGap}>
      {CLOUD_FILTERS.map((f) => (
        <Chip
          key={f}
          variant="segment"
          isFilling
          label={FILTER_LABELS[f]}
          isOn={active.includes(f)}
          onPress={(): void => onToggle(f)}
          accessibilityLabel={`${FILTER_LABELS[f]}, ${counts[f]}`}
          testID={`model-filter-${f}`}
        />
      ))}
    </HStack>
  );
}
