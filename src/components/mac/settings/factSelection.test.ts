import { scrollToRow } from "@/components/mac/scrollToRow";
import { movedSelection, selectionAfterForget } from "@/components/mac/settings/factSelection";
import { asFactId } from "@/lib/types/ids";

const facts = [1, 2, 3].map((id) => ({ id: asFactId(id) }));
const [first, second, third] = facts.map((fact) => fact.id) as [ReturnType<typeof asFactId>, ReturnType<typeof asFactId>, ReturnType<typeof asFactId>];

describe("the facts list", () => {
  it("moves one row at a time and stops at the ends", () => {
    expect(movedSelection(facts, first, 1)).toBe(second);
    expect(movedSelection(facts, third, 1)).toBe(third);
    expect(movedSelection(facts, first, -1)).toBe(first);
    expect(movedSelection(facts, null, 1)).toBe(first);
    expect(movedSelection(facts, null, -1)).toBe(third);
    expect(movedSelection([], null, 1)).toBeNull();
  });

  it("selects the neighbour of a forgotten fact", () => {
    expect(selectionAfterForget(facts, second)).toBe(third);
    expect(selectionAfterForget(facts, third)).toBe(second);
    expect(selectionAfterForget(facts.slice(0, 1), first)).toBeNull();
  });

  it("scrolls only as far as the row needs", () => {
    expect(scrollToRow(2, 28, 0, 212)).toBeNull();
    expect(scrollToRow(9, 28, 0, 212)).toBe(68);
    expect(scrollToRow(1, 28, 68, 212)).toBe(28);
  });
});
