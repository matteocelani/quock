// VoiceOver hears a line that turns up in the window by itself: iOS has no live regions, so its words are announced.
// One change often turns up in several places at once, each with its own words: for one reason only the fullest are said.

import { useEffect } from "react";
import { AccessibilityInfo } from "react-native";
import { LINES_SETTLE_MS, REPLY_TELLS_MS } from "@/components/mac/constants";
import type { SendBlockReason } from "@/modules/chat/hooks/useSendBlock";

type Line = "composer" | "ollama";

interface Said {
  words: string;
  reason: SendBlockReason | null;
}

// The composer's words name the model too, so they are said in place of the line about Ollama.
const FULLEST_FIRST: readonly Line[] = ["composer", "ollama"];

// Outside React: the same line can stand in two places, or come back with the next chat, and is said once.
const shown = new Map<Line, Said>();
const said = new Map<Line, string>();
let timer: ReturnType<typeof setTimeout> | undefined;
let failure: { reason: SendBlockReason | null; at: number } | null = null;

function sayChange(): void {
  timer = undefined;
  const changed = FULLEST_FIRST.flatMap((line) => {
    const now = shown.get(line);
    if (now === undefined) said.delete(line);
    if (now === undefined || said.get(line) === now.words) return [];
    said.set(line, now.words);
    return [now];
  });
  const told = failure !== null && Date.now() - failure.at < REPLY_TELLS_MS ? failure.reason : null;
  // Lines with the same reason are about one thing; with different reasons each has something of its own to say.
  const known = new Set<SendBlockReason>(told === null ? [] : [told]);
  const words = changed.flatMap((now) => {
    if (now.reason !== null && known.has(now.reason)) return [];
    if (now.reason !== null) known.add(now.reason);
    return [now.words];
  });
  // In one go: a second announcement would cut the first one short.
  if (words.length > 0) AccessibilityInfo.announceForAccessibility(words.join(" "));
}

// A reply failed in front of the person and its card is announced: the lines that say the same stay silent.
export function noteReplyFailure(reason: SendBlockReason | null): void {
  failure = { reason, at: Date.now() };
}

// `line` names which one it is; null words mean it is not on screen.
export function useAnnounced(line: Line, words: string | null, reason: SendBlockReason | null): void {
  useEffect(() => {
    if (words === null) shown.delete(line);
    else shown.set(line, { words, reason });
    timer ??= setTimeout(sayChange, LINES_SETTLE_MS);
  }, [line, reason, words]);
}
