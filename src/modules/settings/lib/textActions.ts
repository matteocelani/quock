// The two text actions whose instruction can be reworded, and the pure rules for editing one.

import {
  DEFAULT_DEEP_DIVE_INSTRUCTION,
  DEFAULT_WEB_SEARCH_INSTRUCTION,
} from "@/lib/constants/excerptInstructions";

export type TextAction = "deepDive" | "webSearch";

export interface TextActionInfo {
  title: string;
  footer: string;
  defaultText: string;
}

export const TEXT_ACTIONS = {
  deepDive: {
    title: "Deep Dive",
    footer: "Sent in front of the text you select when you choose Deep Dive.",
    defaultText: DEFAULT_DEEP_DIVE_INSTRUCTION,
  },
  webSearch: {
    title: "Search the Web",
    footer: "Sent in front of the text you select when you choose Search the Web.",
    defaultText: DEFAULT_WEB_SEARCH_INSTRUCTION,
  },
} as const satisfies Record<TextAction, TextActionInfo>;

export function parseTextAction(raw: string | undefined): TextAction | null {
  return raw === "deepDive" || raw === "webSearch" ? raw : null;
}

// What is sent today: the user's wording, or the shipped one while none is stored.
export function currentInstruction(custom: string | null, defaultText: string): string {
  return custom ?? defaultText;
}

// Saving is offered only when the field says something other than what is already in force.
export function isInstructionChanged(draft: string, custom: string | null, defaultText: string): boolean {
  return draft.trim() !== currentInstruction(custom, defaultText).trim();
}

// Wording equal to the shipped text is stored as "none", so a later improvement to the default still reaches the user.
export function instructionToStore(draft: string, defaultText: string): string | null {
  const trimmed = draft.trim();
  return trimmed.length === 0 || trimmed === defaultText.trim() ? null : trimmed;
}
