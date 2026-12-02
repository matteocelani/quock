// Pure list helpers for the Memory pane's remembered facts.

import type { DbMemoryFact } from "@/lib/db/types";
import type { FactId } from "@/lib/types/ids";

export function withoutFact(
  facts: readonly DbMemoryFact[],
  id: FactId,
): DbMemoryFact[] {
  return facts.filter((fact) => fact.id !== id);
}
