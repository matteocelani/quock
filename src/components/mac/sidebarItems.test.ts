import {
  historyItems,
  neighbourChat,
  resultItems,
  rowAfterDelete,
  stepItem,
  titleRowIndex,
} from "@/components/mac/sidebarItems";
import type { ChatSummary } from "@/lib/db/types";
import { asChatId, asMessageId } from "@/lib/types/ids";
import type { Bucket, SearchHit } from "@/modules/chat/lib/chatTimestamp";

const chat = (id: string): ChatSummary => ({ id: asChatId(id), title: id }) as ChatSummary;
const BUCKETS: Bucket[] = [
  { label: "Pinned", rows: [chat("a")] },
  { label: "Today", rows: [chat("b"), chat("c")] },
];
const hit = (id: string, messageId: number | null): SearchHit => ({
  chat: chat(id),
  title: null,
  snippet: null,
  messageId: messageId === null ? null : asMessageId(messageId),
});

describe("the sidebar's items", () => {
  const items = historyItems(BUCKETS);

  it("walks the chats and skips the labels", () => {
    expect(items.map((item) => item.key)).toEqual(["label-Pinned", "chat-a", "label-Today", "chat-b", "chat-c"]);
    expect(stepItem(items, "chat-a", 1)?.key).toBe("chat-b");
    expect(stepItem(items, "chat-b", -1)?.key).toBe("chat-a");
  });

  it("stops at the ends, and starts from one when nothing is selected", () => {
    expect(stepItem(items, "chat-c", 1)).toBeNull();
    expect(stepItem(items, "chat-a", -1)).toBeNull();
    expect(stepItem(items, null, 1)?.key).toBe("chat-a");
    expect(stepItem(items, "gone", -1)?.key).toBe("chat-c");
    expect(stepItem([], null, 1)).toBeNull();
  });

  it("leaves out a result section with nothing in it", () => {
    expect(resultItems({ titles: [], messages: [hit("a", 4)] }).map((item) => item.key)).toEqual([
      "label-In Messages",
      "hit-a-4",
    ]);
  });

  it("edits a title only where a title stands, not in a line found in the messages", () => {
    const line = { before: "", match: "Rome", after: "" };
    const messages = resultItems({ titles: [], messages: [{ ...hit("a", 4), snippet: line }] });
    expect(titleRowIndex(messages, asChatId("a"))).toBe(-1);
    expect(titleRowIndex(resultItems({ titles: [hit("a", null)], messages: [] }), asChatId("a"))).toBe(1);
    expect(titleRowIndex(items, asChatId("b"))).toBe(3);
    expect(titleRowIndex(items, null)).toBe(-1);
  });

  it("gives a deleted chat's place to the next one, and at the end to the one before", () => {
    expect(rowAfterDelete(items, "chat-a")?.key).toBe("chat-b");
    expect(rowAfterDelete(items, "chat-c")?.key).toBe("chat-b");
    expect(rowAfterDelete(historyItems([{ label: "Today", rows: [chat("a")] }]), "chat-a")).toBeNull();
    // The same chat, found twice, is not its own next.
    const twice = resultItems({ titles: [hit("a", null)], messages: [hit("a", 4), hit("b", 5)] });
    expect(rowAfterDelete(twice, "hit-a-title")?.key).toBe("hit-b-5");
  });

  it("goes round the chats for the next and the previous one", () => {
    expect(neighbourChat(BUCKETS, asChatId("c"), 1)).toBe("a");
    expect(neighbourChat(BUCKETS, asChatId("a"), -1)).toBe("c");
    expect(neighbourChat(BUCKETS, null, 1)).toBe("a");
    expect(neighbourChat([], null, 1)).toBeNull();
  });
});
