// Moving through the list of facts with the keys, as any Mac list does.

import type { DbMemoryFact } from "@/lib/db/types";
import type { FactId } from "@/lib/types/ids";

type Facts = readonly Pick<DbMemoryFact, "id">[];

// With nothing selected, Down starts at the top and Up at the bottom; at either end the selection stays.
export function movedSelection(facts: Facts, selectedId: FactId | null, step: 1 | -1): FactId | null {
  const index = facts.findIndex((fact) => fact.id === selectedId);
  if (index === -1) return (step === 1 ? facts[0] : facts[facts.length - 1])?.id ?? null;
  return (facts[index + step] ?? facts[index])?.id ?? null;
}

// The next fact takes the place of a forgotten one, so Delete can be pressed again.
export function selectionAfterForget(facts: Facts, forgottenId: FactId): FactId | null {
  const index = facts.findIndex((fact) => fact.id === forgottenId);
  return (facts[index + 1] ?? facts[index - 1])?.id ?? null;
}

// How far to scroll to bring a row into view, or null when it already is.
export function scrollToRow(index: number, rowHeight: number, offset: number, height: number): number | null {
  const top = index * rowHeight;
  if (top < offset) return top;
  const bottom = top + rowHeight;
  return bottom > offset + height ? bottom - height : null;
}
