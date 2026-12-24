// What the native edit menu does with a selection. The chat screen provides it; Markdown reads it, so no row between
// them has to thread the handlers through its props.

import React, { createContext, useContext } from "react";

export interface SelectionActions {
  // Search the Web is missing for a model without tools.
  canWebSearch: boolean;
  // A reply is streaming: the items stay in the menu but dimmed, as the other reply actions do.
  isDisabled: boolean;
  onDeepDive: (text: string) => void;
  onWebSearch: (text: string) => void;
}

// Undefined is a missing provider; null is a surface that shows markdown with no Deep Dive to offer.
const SelectionActionsContext = createContext<SelectionActions | null | undefined>(undefined);

export interface SelectionActionsProviderProps {
  value: SelectionActions | null;
  children: React.ReactNode;
}

export function SelectionActionsProvider({
  value,
  children,
}: SelectionActionsProviderProps): React.ReactElement {
  return (
    <SelectionActionsContext.Provider value={value}>
      {children}
    </SelectionActionsContext.Provider>
  );
}

// Null where the provider offers no actions: that markdown still selects, it just has no Deep Dive to offer.
export function useSelectionActions(): SelectionActions | null {
  const actions = useContext(SelectionActionsContext);
  if (actions === undefined) {
    throw new Error("useSelectionActions must be used inside SelectionActionsProvider");
  }
  return actions;
}

export const DEEP_DIVE_ACTION_ID = "deepDive";
export const WEB_SEARCH_ACTION_ID = "webSearch";

export interface SelectionMenuItem {
  id: string;
  title: string;
  isDisabled: boolean;
}

// The two items Quock adds after the system ones; the ids come back with the selected text.
export function selectionMenuItems(
  canWebSearch: boolean,
  isDisabled: boolean,
): SelectionMenuItem[] {
  return [
    { id: DEEP_DIVE_ACTION_ID, title: "Deep Dive", isDisabled },
    ...(canWebSearch
      ? [{ id: WEB_SEARCH_ACTION_ID, title: "Search the Web", isDisabled }]
      : []),
  ];
}
