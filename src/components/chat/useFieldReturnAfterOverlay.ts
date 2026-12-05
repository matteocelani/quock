// Opening the drawer or a sheet puts the composer's keyboard away; closing it hands the keyboard back with the field
// focused, as if it had never left (70-system behaviour spec).

import { useCallback, useEffect, useRef } from "react";
import { Keyboard } from "react-native";
import { useOverlayStore } from "@/lib/stores/overlay.store";
import { useIsSidebarOver } from "@/lib/stores/shell.store";

// Returns the handler that tells the hook whether the field is focused.
export function useFieldReturnAfterOverlay(refocus: () => void): (isFocused: boolean) => void {
  // A sidebar beside the page leaves the field where it is; only one slid over the page takes the keyboard.
  const isSidebarOpen = useIsSidebarOver();
  const isSheetUp = useOverlayStore((s) => s.openSheetCount > 0);
  const isOverlayUp = isSidebarOpen || isSheetUp;
  const isFocusedRef = useRef<boolean>(false);
  const shouldReturnRef = useRef<boolean>(false);
  const refocusRef = useRef<() => void>(refocus);
  refocusRef.current = refocus;
  useEffect(() => {
    if (isOverlayUp) {
      // Read before the blur lands: the overlay's own dismissal fires it a moment later.
      if (!isFocusedRef.current) return;
      shouldReturnRef.current = true;
      Keyboard.dismiss();
      return;
    }
    if (!shouldReturnRef.current) return;
    shouldReturnRef.current = false;
    refocusRef.current();
  }, [isOverlayUp]);
  return useCallback((isFocused: boolean): void => {
    isFocusedRef.current = isFocused;
  }, []);
}
