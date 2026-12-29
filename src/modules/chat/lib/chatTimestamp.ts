// Hand-rolled relative timestamp + bucketing helpers for the chat history sheet. Hermes on iOS ships a stripped Intl (no `RelativeTimeFormat` / `DateTimeFormat`), so we cannot lean on `new Intl.RelativeTimeFormat(...).format(...)`. Cadence mirrors iOS Messages: minutes/hours today → "Yesterday" yesterday → weekday this week → month-day older.

import type { ChatSummary, MessageSearchHit } from "@/lib/db/types";
import { markdownToPlainText } from "@/lib/markdown/toPlainText";
import type { ChatId, MessageId } from "@/lib/types/ids";
import { MS_PER_DAY } from "@/modules/chat/constants";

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

// The first `count` rows across the buckets, in order; a bucket left with none goes, so no label stands alone.
export function firstRows(buckets: readonly Bucket[], count: number): Bucket[] {
  let left = count;
  return buckets.flatMap((bucket) => {
    const rows = bucket.rows.slice(0, left);
    left -= rows.length;
    return rows.length > 0 ? [{ ...bucket, rows }] : [];
  });
}

const WEEKDAY_NAMES_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
// A snippet leads in with the one word before the hit and runs on for about three words after it, as drawn.
const SNIPPET_LEAD_MAX_CHARS = 12;
const SNIPPET_TAIL_CHARS = 19;
// How much source after the hit is read for its plain words: enough to close any mark the tail shows.
const SNIPPET_SOURCE_CHARS = 200;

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

// The word right before the hit (its tail when the word is long), with an ellipsis when anything earlier was cut.
function leadIn(before: string): string {
  const wordStart = before.trimEnd().lastIndexOf(" ") + 1;
  const word = before.slice(wordStart);
  if (word.length > SNIPPET_LEAD_MAX_CHARS) return `…${word.slice(-SNIPPET_LEAD_MAX_CHARS)}`;
  return wordStart > 0 ? `…${word}` : word;
}

// The text after the hit up to a word boundary, with an ellipsis when it was cut.
function tailOut(after: string): string {
  if (after.length <= SNIPPET_TAIL_CHARS) return after;
  const cut = after.slice(0, SNIPPET_TAIL_CHARS + 1);
  const wordEnd = cut.lastIndexOf(" ");
  return `${wordEnd > 0 ? cut.slice(0, wordEnd) : cut.slice(0, SNIPPET_TAIL_CHARS)}…`;
}

// The hit's own line and what follows it, without markdown marks. Only this piece is parsed: a search runs at every key.
function plainAround(text: string, query: string): string {
  const index = text.toLowerCase().indexOf(query.trim().toLowerCase());
  if (index < 0) return text;
  const start = text.lastIndexOf("\n", index) + 1;
  return markdownToPlainText(text.slice(start, index + query.length + SNIPPET_SOURCE_CHARS));
}

// A one-line excerpt around the hit, trimmed with an ellipsis on each side that was cut.
export function snippetAround(text: string, query: string): TextParts | null {
  const oneLine = (source: string): string => source.replace(/\s+/g, " ").trim();
  // A query that is itself a mark, such as `**`, is found only in the source.
  const parts = splitAtMatch(oneLine(plainAround(text, query)), query) ?? splitAtMatch(oneLine(text), query);
  if (parts === null) return null;
  return { before: leadIn(parts.before), match: parts.match, after: tailOut(parts.after) };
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
  const titledIds = new Set<ChatId>();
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
