// The rules a remembered fact obeys wherever it comes from: the chat's remember_fact tool and the Memory page share them.

import {
  MEMORY_SECRET_MIN_DIGITS,
  MEMORY_SECRET_MIN_TOKEN_CHARS,
} from "@/lib/constants/magic-numbers";

// A long digit run or an unbroken token reads as a card number or a key, which would replay to the cloud on every send.
const SECRET_PATTERN = new RegExp(
  `\\d{${MEMORY_SECRET_MIN_DIGITS},}|[A-Za-z0-9_+=-]{${MEMORY_SECRET_MIN_TOKEN_CHARS},}`,
);

// Stored form: one line, outer whitespace dropped. Collapsing whitespace keeps the JSON block tidy and is not truncation.
export function cleanFact(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

// Comparison key only, never stored: width, case, spacing and a closing full stop must not make a second copy.
export function normalizeFactKey(text: string): string {
  return cleanFact(text.normalize("NFKC").toLowerCase()).replace(
    /[\s.!…。！]+$/u,
    "",
  );
}

export function isSecretLike(text: string): boolean {
  return SECRET_PATTERN.test(text);
}
