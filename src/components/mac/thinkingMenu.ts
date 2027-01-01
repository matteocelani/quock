// The Thinking menu: one list for every model that can think, in the composer and in the menu bar.

import type { MacMenuItem } from "@/lib/mac/types";
import type { ThinkLevel } from "@/lib/db/chatModesRepository";
import type { ThinkOption } from "@/modules/chat/lib/thinkLevel";

const PREFIX = "think:";

export function thinkingItems(options: readonly ThinkOption[], level: ThinkLevel | null): MacMenuItem[] {
  return options.map((option) => ({
    id: `${PREFIX}${JSON.stringify(option.value)}`,
    title: option.label,
    isChecked: option.value === level,
  }));
}

// Null for an id that is not one of these; a level of null is Automatic.
export function readThinkingItem(id: string): { level: ThinkLevel | null } | null {
  return id.startsWith(PREFIX) ? { level: JSON.parse(id.slice(PREFIX.length)) as ThinkLevel | null } : null;
}

export function thinkingLabel(options: readonly ThinkOption[], level: ThinkLevel | null): string {
  const chosen = options.find((option) => option.value === level);
  return level === null || chosen === undefined ? "Thinking" : `Thinking: ${chosen.label}`;
}
