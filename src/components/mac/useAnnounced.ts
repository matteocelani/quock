// VoiceOver hears a line that turns up in the window by itself: iOS has no live regions, so its words are announced.

import { useEffect } from "react";
import { AccessibilityInfo } from "react-native";

// Outside React: the same line can stand in two places, or come back with the next chat, and is said once.
const lastSaid = new Map<string, string>();

// `line` names which one it is; null words mean it is not on screen.
export function useAnnounced(line: "composer" | "ollama", words: string | null): void {
  useEffect(() => {
    if (words === null) {
      lastSaid.delete(line);
      return;
    }
    if (lastSaid.get(line) === words) return;
    lastSaid.set(line, words);
    AccessibilityInfo.announceForAccessibility(words);
  }, [line, words]);
}
