import { useEffect } from "react";
import { placeTabStop, type TabStop } from "@/components/mac/tabOrder";

// `focus` has to keep its identity, or the stop is placed again at every render.
export function useTabStop(stop: TabStop, focus: () => void, isAvailable = true): void {
  useEffect(() => (isAvailable ? placeTabStop(stop, focus) : undefined), [focus, isAvailable, stop]);
}
