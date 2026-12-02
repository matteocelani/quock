// Pure list helpers for the Memory page's remembered facts, and the check a typed fact passes before it is stored.

import type { DbMemoryFact } from "@/lib/db/types";
import type { FactId } from "@/lib/types/ids";
import {
  MEMORY_FACT_MAX_CHARS,
  MEMORY_SECRET_MIN_DIGITS,
  MEMORY_SECRET_MIN_TOKEN_CHARS,
} from "@/modules/chat/constants";
import { cleanFact, normalizeFactKey } from "@/modules/chat/lib/memoryGate";

// The same shapes the chat gate refuses: a card number or a key would otherwise replay to the cloud on every send.
const SECRET_PATTERN = new RegExp(
  `\\d{${MEMORY_SECRET_MIN_DIGITS},}|[A-Za-z0-9_+=-]{${MEMORY_SECRET_MIN_TOKEN_CHARS},}`,
);

export type FactVerdict =
  | { isValid: true; text: string }
  | { isValid: false; message: string };

export const FACT_MESSAGES = {
  empty: "Type a fact first.",
  tooLong: `Facts can be up to ${MEMORY_FACT_MAX_CHARS} characters.`,
  secret: "That looks like a number or a key, so it isn't saved.",
  duplicate: "That fact is already remembered.",
} as const;

// `ignoreId` is the fact being edited, so saving it unchanged is not a duplicate of itself.
export function checkTypedFact(
  raw: string,
  existing: readonly DbMemoryFact[],
  ignoreId?: FactId,
): FactVerdict {
  const text = cleanFact(raw);
  if (text.length === 0) return { isValid: false, message: FACT_MESSAGES.empty };
  if (Array.from(text).length > MEMORY_FACT_MAX_CHARS) {
    return { isValid: false, message: FACT_MESSAGES.tooLong };
  }
  if (SECRET_PATTERN.test(text)) return { isValid: false, message: FACT_MESSAGES.secret };
  const key = normalizeFactKey(text);
  const twin = existing.find((f) => f.id !== ignoreId && normalizeFactKey(f.content) === key);
  if (twin) return { isValid: false, message: FACT_MESSAGES.duplicate };
  return { isValid: true, text };
}

export function withoutFact(
  facts: readonly DbMemoryFact[],
  id: FactId,
): DbMemoryFact[] {
  return facts.filter((fact) => fact.id !== id);
}

export function withReplacedFact(
  facts: readonly DbMemoryFact[],
  id: FactId,
  content: string,
): DbMemoryFact[] {
  return facts.map((fact) => (fact.id === id ? { ...fact, content } : fact));
}

// Oldest first, as the repository lists them: a restored fact goes back where its id puts it.
export function withInsertedFact(
  facts: readonly DbMemoryFact[],
  fact: DbMemoryFact,
): DbMemoryFact[] {
  if (facts.some((f) => f.id === fact.id)) return [...facts];
  return [...facts, fact].sort((a, b) => a.id - b.id);
}
