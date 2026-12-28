// Keeps a reader who was at the end of the thread there while a reply that has just landed settles into its final height.

import { useCallback, useEffect, useRef } from "react";
import { LANDING_SETTLE_MS } from "@/modules/chat/constants";

// Returns what to call when the thread's height changes. Only right after a landing: later it is the reader who changes
// it, opening a thinking block or a menu, and that must not move the page.
export function useLandingPin(isStreaming: boolean, scrollToTail: () => void): () => void {
  const landedAtRef = useRef<number | null>(null);
  const wasStreamingRef = useRef<boolean>(isStreaming);
  useEffect(() => {
    if (wasStreamingRef.current && !isStreaming) landedAtRef.current = Date.now();
    if (isStreaming) landedAtRef.current = null;
    wasStreamingRef.current = isStreaming;
  }, [isStreaming]);
  return useCallback((): void => {
    const landedAt = landedAtRef.current;
    if (landedAt !== null && Date.now() - landedAt < LANDING_SETTLE_MS) scrollToTail();
  }, [scrollToTail]);
}
