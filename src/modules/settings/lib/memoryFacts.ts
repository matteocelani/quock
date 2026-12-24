// Pure list helpers for the Memory page's remembered facts, and the check a typed fact passes before it is stored.

import { MEMORY_FACT_MAX_CHARS } from "@/lib/constants/magic-numbers";
import type { DbMemoryFact } from "@/lib/db/types";
import type { FactRefusal } from "@/lib/hooks/toastCatalog";
import {
  cleanFact,
  isSecretLike,
  normalizeFactKey,
} from "@/lib/memory/factRules";
import type { FactId } from "@/lib/types/ids";

export type FactVerdict =
  | { isValid: true; text: string }
  | { isValid: false; reason: FactRefusal };

// `ignoreId` is the fact being edited, so saving it unchanged is not a duplicate of itself.
export function checkTypedFact(
  raw: string,
  existing: readonly DbMemoryFact[],
  ignoreId?: FactId,
): FactVerdict {
  const text = cleanFact(raw);
  if (text.length === 0) return { isValid: false, reason: "empty" };
  if (Array.from(text).length > MEMORY_FACT_MAX_CHARS) {
    return { isValid: false, reason: "tooLong" };
  }
  if (isSecretLike(text)) return { isValid: false, reason: "secret" };
  const key = normalizeFactKey(text);
  const twin = existing.find((f) => f.id !== ignoreId && normalizeFactKey(f.content) === key);
  if (twin) return { isValid: false, reason: "duplicate" };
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
