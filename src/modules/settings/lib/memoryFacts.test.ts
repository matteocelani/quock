import type { DbMemoryFact } from "@/lib/db/types";
import { asFactId } from "@/lib/types/ids";
import { withoutFact } from "@/modules/settings/lib/memoryFacts";

const facts: DbMemoryFact[] = [
  { id: asFactId(1), content: "a", createdAt: 1 },
  { id: asFactId(2), content: "b", createdAt: 2 },
];

describe("withoutFact", () => {
  it("drops only the matching fact", () => {
    expect(withoutFact(facts, asFactId(1))).toEqual([facts[1]]);
  });

  it("returns an equal list for an unknown id", () => {
    expect(withoutFact(facts, asFactId(9))).toEqual(facts);
  });
});
