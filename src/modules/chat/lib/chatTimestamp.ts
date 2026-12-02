// Hand-rolled relative timestamp + bucketing helpers for the chat history sheet. Hermes on iOS ships a stripped Intl (no `RelativeTimeFormat` / `DateTimeFormat`), so we cannot lean on `new Intl.RelativeTimeFormat(...).format(...)`. Cadence mirrors iOS Messages: minutes/hours today → "Yesterday" yesterday → weekday this week → month-day older.

import type { ChatSummary, MessageSearchHit } from "@/lib/db/types";
import type { MessageId } from "@/lib/types/ids";

export type BucketLabel =
  | "Pinned"
  | "Today"
  | "Yesterday"
  | "Previous 7 days"
  | "Older";

export interface Bucket {
  label: BucketLabel;
  rows: ChatSummary[];
}

const BUCKET_ORDER: readonly BucketLabel[] = [
  "Pinned",
  "Today",
  "Yesterday",
  "Previous 7 days",
  "Older",
] as const;
const MS_PER_MINUTE = 60 * 1000;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;
const MS_PER_DAY = 24 * MS_PER_HOUR;
const DAYS_IN_WEEK = 7;
// Beyond this many days the absolute month-day form is more readable than "Xd ago".
const RELATIVE_DAY_CUTOFF = 6;
const MONTH_NAMES_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function startOfLocalDay(date: Date): number {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy.getTime();
}

export function formatRelativeTimestamp(
  updatedAt: number,
  now: Date,
): string {
  const diffMs = now.getTime() - updatedAt;
  if (diffMs < MS_PER_MINUTE) return "now";
  if (diffMs < MS_PER_HOUR) {
    const minutes = Math.floor(diffMs / MS_PER_MINUTE);
    return `${minutes}m`;
  }
  if (diffMs < MS_PER_DAY) {
    const hours = Math.floor(diffMs / MS_PER_HOUR);
    return `${hours}h`;
  }
  const startOfToday = startOfLocalDay(now);
  const days = Math.floor(
    (startOfToday - startOfLocalDay(new Date(updatedAt))) / MS_PER_DAY,
  );
  if (days <= 1) return "Yesterday";
  if (days <= RELATIVE_DAY_CUTOFF) return `${days}d`;
  const date = new Date(updatedAt);
  return `${MONTH_NAMES_SHORT[date.getMonth()]} ${date.getDate()}`;
}
// Compare against the start of the local day so "yesterday at 23:55" still buckets as Yesterday.
function bucketFor(updatedAt: number, now: Date): BucketLabel {
  const startOfToday = startOfLocalDay(now);
  const startOfYesterday = startOfToday - MS_PER_DAY;
  const startOfWeek = startOfToday - DAYS_IN_WEEK * MS_PER_DAY;
  if (updatedAt >= startOfToday) return "Today";
  if (updatedAt >= startOfYesterday) return "Yesterday";
  if (updatedAt >= startOfWeek) return "Previous 7 days";
  return "Older";
}

export function groupChats(chats: ChatSummary[]): Bucket[] {
  const now = new Date();
  const map = new Map<BucketLabel, ChatSummary[]>();
  for (const chat of chats) {
    // Pinned rows skip the date buckets; inside Pinned they keep the list's recency order like every other bucket.
    const label = chat.isPinned ? "Pinned" : bucketFor(chat.updatedAt, now);
    const existing = map.get(label);
    if (existing) existing.push(chat);
    else map.set(label, [chat]);
  }
  // Preserve canonical ordering rather than insertion order.
  return BUCKET_ORDER.filter((label) => map.has(label)).map((label) => ({
    label,
    rows: map.get(label) ?? [],
  }));
}

const WEEKDAY_NAMES_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const SNIPPET_CONTEXT_CHARS = 28;

// Date in a search result: Yesterday, a weekday inside the week, month-day beyond.
export function formatSearchDate(updatedAt: number, now: Date): string {
  const days = Math.floor(
    (startOfLocalDay(now) - startOfLocalDay(new Date(updatedAt))) / MS_PER_DAY,
  );
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  const date = new Date(updatedAt);
  if (days <= RELATIVE_DAY_CUTOFF) return WEEKDAY_NAMES_SHORT[date.getDay()];
  return `${MONTH_NAMES_SHORT[date.getMonth()]} ${date.getDate()}`;
}

export interface TextParts {
  before: string;
  match: string;
  after: string;
}

// Splits at the first case-insensitive hit; null when the text does not contain the query.
export function splitAtMatch(text: string, query: string): TextParts | null {
  const needle = query.trim().toLowerCase();
  if (needle.length === 0) return null;
  const index = text.toLowerCase().indexOf(needle);
  if (index < 0) return null;
  return {
    before: text.slice(0, index),
    match: text.slice(index, index + needle.length),
    after: text.slice(index + needle.length),
  };
}

// A one-line excerpt around the hit, trimmed with an ellipsis on each side that was cut.
export function snippetAround(text: string, query: string): TextParts | null {
  const parts = splitAtMatch(text.replace(/\s+/g, " ").trim(), query);
  if (parts === null) return null;
  const isCutBefore = parts.before.length > SNIPPET_CONTEXT_CHARS;
  const isCutAfter = parts.after.length > SNIPPET_CONTEXT_CHARS;
  return {
    before: isCutBefore ? `…${parts.before.slice(-SNIPPET_CONTEXT_CHARS)}` : parts.before,
    match: parts.match,
    after: isCutAfter ? `${parts.after.slice(0, SNIPPET_CONTEXT_CHARS)}…` : parts.after,
  };
}

export interface SearchHit {
  chat: ChatSummary;
  title: TextParts | null;
  snippet: TextParts | null;
  // The message a snippet came from, so opening the hit can scroll to it.
  messageId: MessageId | null;
}
export interface SearchResults {
  titles: SearchHit[];
  messages: SearchHit[];
}

// Title matches first; a chat whose title misses but whose messages hit lands under "In Messages" with the matching line.
export function searchChats(
  chats: ChatSummary[],
  query: string,
  messageHits: readonly MessageSearchHit[],
): SearchResults {
  const titles: SearchHit[] = [];
  const titledIds = new Set<string>();
  for (const chat of chats) {
    const title = splitAtMatch(chat.title, query);
    if (title === null) continue;
    titles.push({ chat, title, snippet: null, messageId: null });
    titledIds.add(chat.id);
  }
  const byId = new Map(chats.map((chat) => [chat.id, chat]));
  const messages: SearchHit[] = [];
  for (const hit of messageHits) {
    const chat = byId.get(hit.chatId);
    if (chat === undefined || titledIds.has(chat.id)) continue;
    const snippet = snippetAround(hit.content, query);
    if (snippet === null) continue;
    messages.push({ chat, title: null, snippet, messageId: hit.messageId });
  }
  return { titles, messages };
}
