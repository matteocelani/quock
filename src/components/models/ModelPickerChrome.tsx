// The model sheet's chrome: the header (× or back, the title, the default model's line), the controls above the list
// (tabs, search, filters), and the library's filter row.

import React from "react";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import X from "lucide-react-native/icons/x";
import { FilterRow } from "@/components/models/FilterChips";
import { Chip } from "@/components/patterns/Chip";
import { useSheetMetrics } from "@/lib/design/sheetMetrics";
import { SheetHeader } from "@/components/layout/SheetHeader";
import { HStack } from "@/components/ui/HStack";
import { IconButton } from "@/components/ui/IconButton";
import { SearchInput } from "@/components/ui/SearchInput";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Stack } from "@/components/ui/Stack";
import { Text } from "@/components/ui/Text";
import { componentLayout } from "@/lib/design/tokens";
import { deviceNoun } from "@/lib/device/idiom";
import type { CloudFilter } from "@/modules/models/lib/cloudList";
import type { PickerTab } from "@/modules/models/lib/modelPicker";
import { formatModelBytes } from "@/modules/models/lib/localModels";

const MP = componentLayout.modelPicker;


interface PickerHeaderProps {
  title: string;
  isLibrary: boolean;
  isDefaultMode: boolean;
  onBack: () => void;
  onClose: () => void;
}
export function PickerHeader({ title, isLibrary, isDefaultMode, onBack, onClose }: PickerHeaderProps): React.ReactElement {
  return (
    <Stack gap={MP.headGap}>
      <SheetHeader
        title={title}
        isInset={false}
        titleCap="modelSheetTitle"
        left={
          <IconButton
            variant="circle"
            icon={isLibrary ? ChevronLeft : X}
            // The chevron draws a step larger than the × (20 against 18), as the frames do.
            {...(isLibrary ? { iconSize: "xl" as const } : {})}
            onPress={isLibrary ? onBack : onClose}
            accessibilityLabel={isLibrary ? "Back" : "Close"}
            testID={isLibrary ? "model-library-back" : "model-close"}
          />
        }
      />
      {isDefaultMode && !isLibrary ? (
        <Text
          variant="footnote"
          tone="muted"
          className="text-center"
          style={{ marginTop: -MP.defaultLinePull }}
          testID="model-default-explanation"
        >
          Used for new chats. Open chats keep their model.
        </Text>
      ) : null}
    </Stack>
  );
}

interface PickerControlsProps {
  hasTabs: boolean;
  tab: PickerTab;
  onTabChange: (tab: PickerTab) => void;
  localCount: number;
  cloudCount: number | null;
  query: string;
  onQueryChange: (query: string) => void;
  isSearchDisabled: boolean;
  shouldFocusSearch: boolean;
  hasFilters: boolean;
  filters: readonly CloudFilter[];
  counts: Record<CloudFilter, number>;
  onToggleFilter: (filter: CloudFilter) => void;
}
export function PickerControls(props: PickerControlsProps): React.ReactElement {
  return (
    <>
      {props.hasTabs ? (
        <SegmentedControl<PickerTab>
          options={[
            { value: "local", label: "Local", count: props.localCount, testID: "model-tab-local" },
            { value: "cloud", label: "Cloud", count: props.cloudCount, testID: "model-tab-cloud" },
          ]}
          value={props.tab}
          onChange={props.onTabChange}
          testID="model-tabs"
        />
      ) : null}
      <SearchInput
        value={props.query}
        onChangeText={props.onQueryChange}
        placeholder="Search models"
        isDisabled={props.isSearchDisabled}
        {...(props.shouldFocusSearch ? { autoFocus: true } : {})}
        testID="model-search"
      />
      {props.hasFilters ? <FilterRow active={props.filters} counts={props.counts} onToggle={props.onToggleFilter} /> : null}
    </>
  );
}

interface LibraryFiltersProps {
  isFitsOnly: boolean;
  onToggleFits: () => void;
  freeBytes: number | null;
  isSearching: boolean;
}
// "Fits this iPhone" on the leading edge, the free space on the trailing one; they wrap at accessibility sizes. A search
// looks through every model, so the filter steps aside for it, as the tabs do for theirs.
export function LibraryFilters({
  isFitsOnly,
  onToggleFits,
  freeBytes,
  isSearching,
}: LibraryFiltersProps): React.ReactElement | null {
  const m = useSheetMetrics();
  if (isSearching && freeBytes === null) return null;
  return (
    <HStack
      isWrapping
      justify={isSearching ? "end" : "between"}
      rowGap={m.filterGap}
      testID="model-library-filters"
    >
      {isSearching ? null : (
        <Chip
          label={`Fits this ${deviceNoun()}`}
          isOn={isFitsOnly}
          onPress={onToggleFits}
          testID="model-library-fits"
        />
      )}
      {freeBytes !== null ? (
        <Text variant="footnote" tone="muted" style={{ paddingRight: MP.freeSpaceInset }}>
          {formatModelBytes(freeBytes)} free
        </Text>
      ) : null}
    </HStack>
  );
}
