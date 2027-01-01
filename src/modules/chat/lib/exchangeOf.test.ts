import type { DbMessage } from "@/lib/db/types";
import { exchangeOf } from "@/modules/chat/lib/exchangeOf";

const thread = [
  { id: 1, role: "assistant" },
  { id: 2, role: "user" },
  { id: 3, role: "assistant" },
  { id: 4, role: "tool" },
  { id: 5, role: "user" },
] as unknown as DbMessage[];

describe("exchangeOf", () => {
  it("gives a question and everything that answers it the same id", () => {
    expect(thread.map((_message, index) => exchangeOf(thread, index))).toEqual([null, 2, 2, 2, 5]);
  });
});
