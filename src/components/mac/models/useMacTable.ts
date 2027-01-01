import React from "react";
import type { MacKey, MacKeysHandle } from "@/lib/mac/MacKeys";
import { isDoubleClick, nextSelection, type RowPress } from "@/modules/models/lib/macModelTable";

export interface MacTableHandlers {
  // Return, or a double click.
  onUse: (name: string) => void;
  onDetails?: (name: string) => void;
  onDelete?: (name: string) => void;
}

export interface MacTableState {
  keysRef: React.RefObject<MacKeysHandle | null>;
  keys: readonly MacKey[];
  selected: string | null;
  isFocused: boolean;
  select: React.Dispatch<React.SetStateAction<string | null>>;
  onFocusChange: (isFocused: boolean) => void;
  onKey: (key: MacKey) => void;
  onPressRow: (name: string) => void;
  // From the filter field: the keyboard moves in, on a row it can go on from.
  enter: () => void;
}

const ALL_KEYS: readonly MacKey[] = ["up", "down", "return", "space", "delete"];

// The selection of a table and everything the keyboard and the pointer do to it. `names` are its rows, top to bottom.
export function useMacTable(names: readonly string[], { onUse, onDetails, onDelete }: MacTableHandlers): MacTableState {
  const keysRef = React.useRef<MacKeysHandle>(null);
  const lastPress = React.useRef<RowPress | null>(null);
  const [selected, select] = React.useState<string | null>(null);
  const [isFocused, onFocusChange] = React.useState<boolean>(false);
  const isShown = selected !== null && names.includes(selected);
  const keys = ALL_KEYS.filter(
    (key) => (key !== "space" || onDetails !== undefined) && (key !== "delete" || onDelete !== undefined),
  );
  const onKey = (key: MacKey): void => {
    if (key === "up" || key === "down") select(nextSelection(names, selected, key === "down" ? 1 : -1));
    else if (!isShown) return;
    else if (key === "return") onUse(selected);
    else if (key === "space") onDetails?.(selected);
    else if (key === "delete") onDelete?.(selected);
  };
  const onPressRow = (name: string): void => {
    const press = { name, at: Date.now() };
    const isSecond = isDoubleClick(lastPress.current, press);
    lastPress.current = isSecond ? null : press;
    select(name);
    keysRef.current?.focus();
    if (isSecond) onUse(name);
  };
  const enter = (): void => {
    if (!isShown) select(nextSelection(names, null, 1));
    keysRef.current?.focus();
  };
  return { keysRef, keys, selected, isFocused, select, onFocusChange, onKey, onPressRow, enter };
}
