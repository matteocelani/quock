import type { DbMemoryFact } from "@/lib/db/types";
import { asFactId } from "@/lib/types/ids";
import {
  FACT_MESSAGES,
  checkTypedFact,
  withInsertedFact,
  withReplacedFact,
  withoutFact,
} from "@/modules/settings/lib/memoryFacts";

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

describe("withReplacedFact", () => {
  it("rewrites one fact and keeps the rest", () => {
    const next = withReplacedFact(facts, asFactId(2), "B");
    expect(next.map((f) => f.content)).toEqual(["a", "B"]);
    expect(facts[1]?.content).toBe("b");
  });
});

describe("withInsertedFact", () => {
  it("puts a restored fact back in id order", () => {
    const rest = withoutFact(facts, asFactId(1));
    expect(withInsertedFact(rest, facts[0] as DbMemoryFact).map((f) => f.id)).toEqual([
      asFactId(1),
      asFactId(2),
    ]);
  });

  it("does not duplicate a fact that is already listed", () => {
    expect(withInsertedFact(facts, facts[0] as DbMemoryFact)).toHaveLength(2);
  });
});

describe("checkTypedFact", () => {
  it("collapses whitespace and accepts a plain sentence", () => {
    expect(checkTypedFact("  Likes   tea \n", facts)).toEqual({ isValid: true, text: "Likes tea" });
  });

  it("refuses an empty fact", () => {
    expect(checkTypedFact("   ", facts)).toEqual({ isValid: false, message: FACT_MESSAGES.empty });
  });

  it("refuses one over the character limit", () => {
    expect(checkTypedFact("x ".repeat(150), facts)).toEqual({
      isValid: false,
      message: FACT_MESSAGES.tooLong,
    });
  });

  it("refuses a card number or a key", () => {
    expect(checkTypedFact("my card is 4111111111111111", facts).isValid).toBe(false);
    expect(checkTypedFact("sk_live_" + "a".repeat(40), facts).isValid).toBe(false);
  });

  it("refuses a twin written with other case or a closing stop", () => {
    expect(checkTypedFact("A.", facts)).toEqual({ isValid: false, message: FACT_MESSAGES.duplicate });
  });

  it("lets a fact be saved unchanged by ignoring itself", () => {
    expect(checkTypedFact("a", facts, asFactId(1)).isValid).toBe(true);
  });
});
