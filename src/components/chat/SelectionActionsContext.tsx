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

const SelectionActionsContext = createContext<SelectionActions | null>(null);

export interface SelectionActionsProviderProps {
  value: SelectionActions;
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

// Null outside a chat: markdown shown elsewhere still selects, it just has no Deep Dive to offer.
export function useOptionalSelectionActions(): SelectionActions | null {
  return useContext(SelectionActionsContext);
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
