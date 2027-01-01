// The Mac's Thinking menu, built from what the model's server says it accepts. A value it does not list is a 400.

import type { ThinkLevel } from "@/lib/db/chatModesRepository";

export interface ThinkOption {
  // Null leaves it to the model.
  value: ThinkLevel | null;
  label: string;
}

const AUTOMATIC: ThinkOption = { value: null, label: "Automatic" };
const ON: ThinkOption = { value: true, label: "On" };
const OFF: ThinkOption = { value: false, label: "Off" };
// Level names that are not one word with a capital.
const LEVEL_LABELS: Readonly<Record<string, string>> = { xhigh: "Extra High" };

function labelOf(level: string): string {
  return LEVEL_LABELS[level] ?? `${level.charAt(0).toUpperCase()}${level.slice(1)}`;
}

// Empty for a model that cannot think, where the menu is not shown. In the server's order, "Off" last.
export function thinkOptions(values: readonly ThinkLevel[]): ThinkOption[] {
  const levels = values.filter((value): value is string => typeof value === "string");
  const named = levels.map((level): ThinkOption => ({ value: level, label: labelOf(level) }));
  const choices = named.length > 0 ? named : values.includes(true) ? [ON] : [];
  if (choices.length === 0) return [];
  return [AUTOMATIC, ...choices, ...(values.includes(false) ? [OFF] : [])];
}

// What the chat asks of this model: a level kept from another model that this one lacks goes back to automatic.
export function thinkFor(level: ThinkLevel | null, values: readonly ThinkLevel[]): ThinkLevel | null {
  return thinkOptions(values).some((option) => option.value === level) ? level : null;
}
