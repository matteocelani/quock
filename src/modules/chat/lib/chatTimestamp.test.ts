import type { ChatSummary, MessageSearchHit } from "@/lib/db/types";
import { asChatId, asMessageId } from "@/lib/types/ids";
import {
  firstRows,
  formatRelativeTimestamp,
  formatSearchDate,
  groupChats,
  searchChats,
  snippetAround,
  splitAtMatch,
} from "@/modules/chat/lib/chatTimestamp";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function summary(id: string, updatedAt: number): ChatSummary {
  // Only `updatedAt` drives bucketing; the rest of the row is irrelevant here.
  return { id: asChatId(id), updatedAt } as unknown as ChatSummary;
}

describe("formatRelativeTimestamp", () => {
  // Fixed local noon so the start-of-day math is unambiguous regardless of when the suite runs.
  const now = new Date(2026, 5, 18, 12, 0, 0);
  const at = (ms: number) => formatRelativeTimestamp(now.getTime() - ms, now);

  it("shows 'now' under a minute", () => {
    expect(at(30 * 1000)).toBe("now");
  });

  it("shows minutes under an hour", () => {
    expect(at(5 * 60 * 1000)).toBe("5m");
  });

  it("shows hours under a day", () => {
    expect(at(3 * 60 * 60 * 1000)).toBe("3h");
  });

  it("shows 'Yesterday' one calendar day back", () => {
    expect(formatRelativeTimestamp(new Date(2026, 5, 17, 12, 0, 0).getTime(), now)).toBe(
      "Yesterday",
    );
  });

  it("shows day count within the past week", () => {
    expect(formatRelativeTimestamp(new Date(2026, 5, 15, 12, 0, 0).getTime(), now)).toBe(
      "3d",
    );
  });

  it("falls back to an absolute month-day past the week cutoff", () => {
    expect(formatRelativeTimestamp(new Date(2026, 5, 8, 12, 0, 0).getTime(), now)).toBe(
      "Jun 8",
    );
  });
});

describe("firstRows", () => {
  const rows = ["a", "b", "c"].map((id) => summary(id, 0));
  const buckets = [
    { label: "Today" as const, rows: rows.slice(0, 2) },
    { label: "Older" as const, rows: rows.slice(2) },
  ];

  it("counts across the buckets and leaves out one with no row left", () => {
    expect(firstRows(buckets, 1)).toEqual([{ label: "Today", rows: [rows[0]] }]);
    expect(firstRows(buckets, 2)).toEqual([buckets[0]]);
    expect(firstRows(buckets, 9)).toEqual(buckets);
  });
});

describe("groupChats", () => {
  it("returns no buckets for an empty list", () => {
    expect(groupChats([])).toEqual([]);
  });

  it("groups by recency and emits buckets in canonical order", () => {
    const nowMs = Date.now();
    const older = summary("old", nowMs - 30 * MS_PER_DAY);
    const today = summary("new", nowMs);

    // Pass Older first to prove output ordering follows BUCKET_ORDER, not insertion order.
    const buckets = groupChats([older, today]);

    expect(buckets.map((b) => b.label)).toEqual(["Today", "Older"]);
    expect(buckets[0].rows).toEqual([today]);
    expect(buckets[1].rows).toEqual([older]);
  });

  it("puts pinned chats first, ahead of today, whatever their age", () => {
    const nowMs = Date.now();
    const today = summary("new", nowMs);
    const pinnedOld = {
      ...summary("pinned-old", nowMs - 30 * MS_PER_DAY),
      isPinned: true,
    };
    const pinnedNew = { ...summary("pinned-new", nowMs), isPinned: true };

    const buckets = groupChats([pinnedNew, today, pinnedOld]);

    expect(buckets.map((b) => b.label)).toEqual(["Pinned", "Today"]);
    expect(buckets[0].rows).toEqual([pinnedNew, pinnedOld]);
    expect(buckets[1].rows).toEqual([today]);
  });
});

describe("formatSearchDate", () => {
  const now = new Date(2026, 2, 10, 12, 0);
  it("names today and yesterday, then a weekday, then month-day", () => {
    expect(formatSearchDate(now.getTime(), now)).toBe("Today");
    expect(formatSearchDate(new Date(2026, 2, 9, 9).getTime(), now)).toBe("Yesterday");
    expect(formatSearchDate(new Date(2026, 2, 8, 9).getTime(), now)).toBe("Sun");
    expect(formatSearchDate(new Date(2026, 1, 12, 9).getTime(), now)).toBe("Feb 12");
  });
});

describe("text matching", () => {
  it("splits at the first case-insensitive hit", () => {
    expect(splitAtMatch("Regex to validate", "regex")).toEqual({
      before: "",
      match: "Regex",
      after: " to validate",
    });
    expect(splitAtMatch("Regex", "  ")).toBeNull();
    expect(splitAtMatch("Regex", "zzz")).toBeNull();
  });

  it("trims a long excerpt around the hit with ellipses", () => {
    const text = `${"a".repeat(60)} regex ${"b".repeat(60)}`;
    const parts = snippetAround(text, "regex");
    expect(parts?.match).toBe("regex");
    expect(parts?.before.startsWith("…")).toBe(true);
    expect(parts?.after.endsWith("…")).toBe(true);
  });

  it("leads in with one word and cuts the tail at a word boundary", () => {
    expect(snippetAround("Anchor it, then this regex finds every date in that format.", "regex")).toEqual({
      before: "…this ",
      match: "regex",
      after: " finds every date…",
    });
    expect(snippetAround("A regex here", "regex")).toEqual({ before: "A ", match: "regex", after: " here" });
  });

  it("shows the words without their markdown marks", () => {
    expect(snippetAround("Intro.\n\nIt says **KIWI 742**. Two shapes follow.", "kiwi")).toEqual({
      before: "…says ",
      match: "KIWI",
      after: " 742. Two shapes…",
    });
    expect(snippetAround("# Plan\n- run `pnpm test` first", "pnpm")?.after).toBe(" test first");
  });

  it("still finds a query that is a mark, or that runs over a line", () => {
    expect(snippetAround("a **bold** word", "**")?.match).toBe("**");
    expect(snippetAround("one two\nthree four", "two three")?.match).toBe("two three");
  });
});

describe("searchChats", () => {
  const hit = (chat: ChatSummary, content: string, messageId = 7): MessageSearchHit => ({
    chatId: chat.id,
    messageId: asMessageId(messageId),
    content,
  });
  it("puts title hits first and message hits under messages", () => {
    const byTitle = { ...summary("t", 1), title: "Regex tips" };
    const byMessage = { ...summary("e", 2), title: "Logs" };
    const none = { ...summary("n", 3), title: "Other" };
    const result = searchChats(
      [byMessage, byTitle, none],
      "regex",
      [hit(byMessage, "use a regex here", 9)],
    );
    expect(result.titles.map((h) => h.chat.id)).toEqual([byTitle.id]);
    expect(result.messages.map((h) => h.chat.id)).toEqual([byMessage.id]);
    expect(result.messages[0].messageId).toBe(9);
    expect(result.messages[0].snippet?.match).toBe("regex");
  });

  it("lists a chat once, under its title, and drops hits for chats not in the list", () => {
    const both = { ...summary("b", 1), title: "Regex" };
    const hidden = summary("h", 2);
    const result = searchChats([both], "regex", [
      hit(both, "a regex"),
      hit(hidden, "a regex"),
    ]);
    expect(result.titles).toHaveLength(1);
    expect(result.messages).toHaveLength(0);
  });
});
