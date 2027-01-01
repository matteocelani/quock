import ListFilter from "lucide-react-native/icons/list-filter";
import React from "react";
import { MacField } from "@/components/mac/MacField";
import type { TextFieldHandle } from "@/components/ui/TextField";
import { macModelsFilter } from "@/lib/design/tokens/components/macModels";
import { MacKeys, type MacKey } from "@/lib/mac/MacKeys";
import { useMacModelsStore } from "@/modules/models/stores/macModels.store";

export interface MacModelsFilterProps {
  query: string;
  onQueryChange: (query: string) => void;
  // Down, or Esc on an empty field: the keyboard goes to the table.
  onLeave: () => void;
}

const KEYS: readonly MacKey[] = ["down", "escape"];

// Filters names as they are typed. ⌘F comes here while the Models window is in front.
export function MacModelsFilter({ query, onQueryChange, onLeave }: MacModelsFilterProps): React.ReactElement {
  const field = React.useRef<TextFieldHandle>(null);
  const signal = useMacModelsStore((s) => s.filterFocusSignal);
  const handled = React.useRef(signal);
  React.useEffect(() => {
    if (handled.current === signal) return;
    handled.current = signal;
    field.current?.focus();
  }, [signal]);
  React.useEffect(() => {
    const { setHasFilter } = useMacModelsStore.getState();
    setHasFilter(true);
    return (): void => setHasFilter(false);
  }, []);
  const { top, side, bottom, width } = macModelsFilter;
  return (
    <MacKeys
      keys={KEYS}
      onKey={(key): void => (key === "escape" && query !== "" ? onQueryChange("") : onLeave())}
      style={{ width, marginTop: top, marginHorizontal: side, marginBottom: bottom, alignSelf: "flex-end" }}
    >
      <MacField
        ref={field}
        value={query}
        onChangeText={onQueryChange}
        placeholder="Filter"
        icon={ListFilter}
        hasClear
        accessibilityLabel="Filter"
        testID="mac-models-filter"
      />
    </MacKeys>
  );
}
