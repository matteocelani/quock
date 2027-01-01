// A new chat is first titled with its opening line, then given a short generated title once the first reply lands.

import type { WireChatMessage } from "@/modules/chat/api/chat";
import {
  CHAT_AUTO_TITLE_MAX_CHARS,
  CHAT_GENERATED_TITLE_MAX_CHARS,
  CHAT_TITLE_SOURCE_MAX_CHARS,
} from "@/modules/chat/constants";

const TITLE_INSTRUCTION =
  "Write a title of 3 to 6 words for the conversation below, in the language the user wrote in. " +
  "Reply with the title only: no quotes, no trailing punctuation, no explanation.";

const THINK_BLOCK = /<think>[\s\S]*?(<\/think>|$)/gi;
const TITLE_LABEL = /^(title|titolo|titre|título|titel)\s*:\s*/i;
// Emphasis and heading marks only: an underscore inside a word (snake_case) is part of the title.
const MARKDOWN_MARKS = /[*`]+|^#+\s*/g;
const EDGE_QUOTES = /^["'“”‘’«»„]+|["'“”‘’«»„]+$/g;
const TRAILING_PUNCTUATION = /[\s.,;:!?…。、！？]+$/;

// The placeholder written at send time; a title still equal to it means the user never renamed the chat.
export function placeholderChatTitle(firstMessage: string): string {
  return (
    firstMessage.trim().split("\n")[0]?.slice(0, CHAT_AUTO_TITLE_MAX_CHARS) ??
    ""
  );
}

// Only the first message and the first reply ride the request: no attachments, memory or tools.
export function buildTitleRequest(
  userText: string,
  replyText: string,
): WireChatMessage[] {
  const user = userText.trim().slice(0, CHAT_TITLE_SOURCE_MAX_CHARS);
  const reply = replyText.trim().slice(0, CHAT_TITLE_SOURCE_MAX_CHARS);
  return [
    { role: "system", content: TITLE_INSTRUCTION },
    { role: "user", content: `User: ${user}\n\nAssistant: ${reply}` },
  ];
}

// Models wrap the title in quotes, markdown or a "Title:" label however they are asked, so all of it is peeled off.
// With `isLongRefused` an overlong line counts as no title: a small local model answers or repeats the request instead.
export function sanitizeChatTitle(raw: string, isLongRefused = false): string | null {
  const firstLine =
    raw
      .replace(THINK_BLOCK, "")
      .split("\n")
      .map((line) => line.trim())
      .find((line) => line.length > 0) ?? "";
  const cleaned = firstLine
    .replace(MARKDOWN_MARKS, "")
    .trim()
    .replace(TITLE_LABEL, "")
    .replace(EDGE_QUOTES, "")
    .replace(TRAILING_PUNCTUATION, "")
    .replace(EDGE_QUOTES, "")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length === 0) return null;
  if (cleaned.length <= CHAT_GENERATED_TITLE_MAX_CHARS) return cleaned;
  if (isLongRefused) return null;
  const cut = cleaned.slice(0, CHAT_GENERATED_TITLE_MAX_CHARS);
  const lastSpace = cut.lastIndexOf(" ");
  const capped = lastSpace > 0 ? cut.slice(0, lastSpace) : cut;
  return capped.replace(TRAILING_PUNCTUATION, "");
}
