// Brings up the row whose title is being edited, wherever the rename was asked from: its menu, a search, the menu bar.

import type { FlashListRef } from "@shopify/flash-list";
import { useEffect } from "react";
import { titleRowIndex, type SidebarItem } from "@/components/mac/sidebarItems";
import { useMacWindowStore } from "@/lib/stores/macWindow.store";

export interface SidebarRenameArgs {
  items: readonly SidebarItem[];
  list: React.RefObject<FlashListRef<SidebarItem> | null>;
  scrollToRow: (index: number) => void;
  // The chats have been read, so a row that is missing really is.
  isLoaded: boolean;
  isSearching: boolean;
  onClearSearch: () => void;
}

// The key of the row that is a field, or null.
export function useSidebarRename({
  items,
  list,
  scrollToRow,
  isLoaded,
  isSearching,
  onClearSearch,
}: SidebarRenameArgs): string | null {
  const renamingId = useMacWindowStore((s) => s.renamingId);
  const setRenaming = useMacWindowStore((s) => s.setRenaming);
  const index = renamingId === null ? -1 : titleRowIndex(items, renamingId);
  useEffect(() => {
    if (renamingId === null || !isLoaded) return;
    if (index === -1) {
      // A search hides the chat's own row, the one its title is edited in.
      if (isSearching) onClearSearch();
      else setRenaming(null);
      return;
    }
    if (list.current?.getLayout(index) === undefined) return;
    const { startIndex, endIndex } = list.current.computeVisibleIndices();
    if (index < startIndex || index > endIndex) scrollToRow(index);
  }, [index, isLoaded, isSearching, list, onClearSearch, renamingId, scrollToRow, setRenaming]);
  return items[index]?.key ?? null;
}
