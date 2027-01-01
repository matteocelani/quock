// The sidebar's list as flat items, so one keyboard walks the history and the search results alike.

import type { ChatSummary } from "@/lib/db/types";
import type { ChatId } from "@/lib/types/ids";
import type { Bucket, SearchHit, SearchResults } from "@/modules/chat/lib/chatTimestamp";

export interface SidebarChatItem {
  kind: "chat";
  key: string;
  chat: ChatSummary;
  hit: SearchHit | null;
}

export type SidebarItem = { kind: "label"; key: string; label: string } | SidebarChatItem;

export function historyItems(buckets: readonly Bucket[]): SidebarItem[] {
  return buckets.flatMap((bucket): SidebarItem[] => [
    { kind: "label", key: `label-${bucket.label}`, label: bucket.label },
    ...bucket.rows.map((chat): SidebarItem => ({ kind: "chat", key: `chat-${chat.id}`, chat, hit: null })),
  ]);
}

function hitItems(label: string, hits: readonly SearchHit[]): SidebarItem[] {
  if (hits.length === 0) return [];
  return [
    { kind: "label", key: `label-${label}`, label },
    ...hits.map(
      (hit): SidebarItem => ({
        kind: "chat",
        key: `hit-${hit.chat.id}-${hit.messageId ?? "title"}`,
        chat: hit.chat,
        hit,
      }),
    ),
  ];
}

export function resultItems(results: SearchResults): SidebarItem[] {
  return [...hitItems("Titles", results.titles), ...hitItems("In Messages", results.messages)];
}

// The next row with a chat in it, labels skipped; from nowhere, the first one going down and the last going up.
export function stepItem(items: readonly SidebarItem[], from: string | null, step: 1 | -1): SidebarItem | null {
  const rows = items.filter((item) => item.kind === "chat");
  const at = from === null ? -1 : rows.findIndex((item) => item.key === from);
  if (at === -1) return (step === 1 ? rows[0] : rows.at(-1)) ?? null;
  return rows[at + step] ?? null;
}

// Where a chat's title can be edited: its own row or a title result, never a line found in its messages. -1 for nowhere.
export function titleRowIndex(items: readonly SidebarItem[], chatId: ChatId | null): number {
  return items.findIndex((item) => item.kind === "chat" && item.chat.id === chatId && item.hit?.snippet == null);
}

// The row that takes over from a deleted chat's: the next one, or the one before at the end. Null with no other chat.
export function rowAfterDelete(items: readonly SidebarItem[], key: string): SidebarChatItem | null {
  const at = items.findIndex((item) => item.key === key);
  const deleted = items[at];
  if (deleted?.kind !== "chat") return null;
  // A search can show the same chat twice.
  const isOther = (item: SidebarItem): item is SidebarChatItem => item.kind === "chat" && item.chat.id !== deleted.chat.id;
  return items.slice(at + 1).find(isOther) ?? items.slice(0, at).findLast(isOther) ?? null;
}

// The chat before or after the open one, in the order the sidebar shows them; it goes round at the ends.
export function neighbourChat(buckets: readonly Bucket[], current: ChatId | null, step: 1 | -1): ChatId | null {
  const ids = buckets.flatMap((bucket) => bucket.rows.map((chat) => chat.id));
  if (ids.length === 0) return null;
  const at = current === null ? -1 : ids.indexOf(current);
  if (at === -1) return (step === 1 ? ids[0] : ids.at(-1)) ?? null;
  return ids[(at + step + ids.length) % ids.length] ?? null;
}
