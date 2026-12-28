import type { DbAttachment, DbMemoryFact, DbMessage } from "@/lib/db/types";
import { asChatId, asFactId, asMessageId } from "@/lib/types/ids";
import { toOnDeviceTurns } from "@/modules/chat/api/onDeviceChat";
import {
  addMemory,
  readOnDeviceOpening,
  readWireHistory,
} from "@/modules/chat/lib/chatOpening";

const CHAT = asChatId("chat-1");
const FACT: DbMemoryFact = {
  id: asFactId(1),
  content: "Lives in Turin",
  createdAt: 0,
};

function row(
  id: number,
  role: "user" | "assistant",
  content: string,
): DbMessage {
  return { id: asMessageId(id), role, content, hasReadWeb: false } as DbMessage;
}

function store(rows: DbMessage[], attachments: DbAttachment[] = []) {
  return {
    messages: { listByChat: () => Promise.resolve(rows) },
    attachments: { listByChatForWire: () => Promise.resolve(attachments) },
    memory: { list: (): Promise<DbMemoryFact[]> => Promise.resolve([FACT]) },
  };
}

const OPTIONS = {
  hasVision: false,
  isMemoryEnabled: true,
  hasConfirmedTools: false,
};

describe("readOnDeviceOpening", () => {
  it("is what the next message is sent behind, turn for turn", async () => {
    const past = [row(1, "user", "Hi"), row(2, "assistant", "Hello")];
    const opening = await readOnDeviceOpening(store(past), CHAT, OPTIONS);
    expect(opening.map((t) => t.role)).toEqual(["system", "user", "assistant"]);

    // The send, with its own message and the empty reply it leaves out.
    const sent = [...past, row(3, "user", "And now?"), row(4, "assistant", "")];
    const history = await readWireHistory(
      store(sent),
      CHAT,
      false,
      asMessageId(4),
    );
    const { messages } = await addMemory(
      history,
      store([]).memory,
      true,
      false,
    );
    expect(toOnDeviceTurns(messages)).toEqual([
      ...opening,
      { role: "user", content: "And now?" },
    ]);
  });

  it("is nothing while the last question has no answer: Try Again goes on from elsewhere", async () => {
    const unanswered = [row(1, "user", "Hello"), row(2, "assistant", "")];
    await expect(
      readOnDeviceOpening(store(unanswered), CHAT, OPTIONS),
    ).resolves.toEqual([]);
  });

  it("is nothing after a reply that was cut, which Continue picks up where it stopped", async () => {
    const cut: DbMessage = {
      ...row(2, "assistant", "Once upon"),
      status: "interrupted",
    };
    const past = [row(1, "user", "Tell me a story"), cut];
    await expect(
      readOnDeviceOpening(store(past), CHAT, OPTIONS),
    ).resolves.toEqual([]);

    // Once the chat has moved on, the cut reply is a turn like any other.
    const later = [...past, row(3, "user", "Hi"), row(4, "assistant", "Hello")];
    await expect(
      readOnDeviceOpening(store(later), CHAT, OPTIONS),
    ).resolves.toHaveLength(5);
  });

  it("holds the notes alone in a new chat, and nothing without them", async () => {
    const withNotes = await readOnDeviceOpening(store([]), CHAT, OPTIONS);
    expect(withNotes).toHaveLength(1);
    await expect(
      readOnDeviceOpening(store([]), CHAT, {
        ...OPTIONS,
        isMemoryEnabled: false,
      }),
    ).resolves.toEqual([]);
  });
});

describe("addMemory", () => {
  const messages = [{ role: "user" as const, content: "Hi" }];

  it("lets the model edit notes only with confirmed tools and nothing untrusted", async () => {
    const { memory } = store([]);
    const edits = async (hasUntrustedContext: boolean, hasTools: boolean) =>
      (
        await addMemory(
          { messages, hasUntrustedContext },
          memory,
          true,
          hasTools,
        )
      ).canEditMemory;
    await expect(edits(false, true)).resolves.toBe(true);
    await expect(edits(true, true)).resolves.toBe(false);
    await expect(edits(false, false)).resolves.toBe(false);
  });

  it("sends the chat without notes when they cannot be read", async () => {
    const warn = jest
      .spyOn(console, "warn")
      .mockImplementation(() => undefined);
    const memory = { list: () => Promise.reject(new Error("locked")) };
    const history = { messages, hasUntrustedContext: false };
    await expect(addMemory(history, memory, true, true)).resolves.toEqual({
      messages,
      canEditMemory: false,
    });
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
