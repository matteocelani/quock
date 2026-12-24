import { hasTurnReadWeb } from "@/modules/chat/lib/turnReadWeb";

const user = (hasReadWeb = false): { role: "user"; hasReadWeb: boolean } => ({ role: "user", hasReadWeb });
const reply = (hasReadWeb = false): { role: "assistant"; hasReadWeb: boolean } => ({ role: "assistant", hasReadWeb });

describe("hasTurnReadWeb", () => {
  it("is false when no reply of the turn ran a web tool", () => {
    expect(hasTurnReadWeb([user(), reply()], 0)).toBe(false);
  });
  it("is true when a reply of the turn ran a web tool", () => {
    expect(hasTurnReadWeb([user(), reply(true)], 0)).toBe(true);
  });
  it("stops at the next user turn", () => {
    expect(hasTurnReadWeb([user(), reply(), user(), reply(true)], 0)).toBe(false);
    expect(hasTurnReadWeb([user(), reply(), user(), reply(true)], 2)).toBe(true);
  });
  it("keeps the mark the migration put on an older user row", () => {
    expect(hasTurnReadWeb([user(true), reply()], 0)).toBe(true);
  });
  it("is false for a turn still waiting on its reply", () => {
    expect(hasTurnReadWeb([user()], 0)).toBe(false);
  });
});
