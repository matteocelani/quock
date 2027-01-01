import type { DbMessage } from "@/lib/db/types";
import { chatFacts, NO_CHAT_FACTS } from "@/modules/chat/lib/chatFacts";

const message = (fields: Partial<DbMessage>): DbMessage =>
  ({ role: "user", status: "complete", versionIndex: 0, versionCount: 1, ...fields }) as DbMessage;

describe("chatFacts", () => {
  it("says nothing of an empty chat", () => {
    expect(chatFacts([])).toEqual(NO_CHAT_FACTS);
  });

  it("looks at the last reply, not at one before it", () => {
    const facts = chatFacts([
      message({}),
      message({ role: "assistant", versionIndex: 1, versionCount: 3 }),
      message({}),
      message({ role: "assistant", status: "streaming" }),
    ]);
    expect(facts).toMatchObject({ hasReply: true, hasFinishedReply: false, hasPreviousVersion: false, hasNextVersion: false });
  });

  it("finds the versions on both sides of the one shown", () => {
    const facts = chatFacts([message({}), message({ role: "assistant", versionIndex: 1, versionCount: 3 })]);
    expect(facts).toMatchObject({ hasFinishedReply: true, hasPreviousVersion: true, hasNextVersion: true });
  });
});
