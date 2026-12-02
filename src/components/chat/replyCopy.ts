// Pure copy for the assistant row: failure notices, live tool status and the thinking pill label.

import type { MessageErrorCode } from "@/lib/db/types";

export type ReplyNoticeIcon = "wifi-off" | "gauge" | "circle-alert";

export interface ReplyNoticeCopy {
  icon: ReplyNoticeIcon;
  title: string;
  detail: string;
}

// Worded so the user can tell whose side the failure is on; only the glyph is red, the text stays in label colours.
const NOTICE_COPY: Record<MessageErrorCode, ReplyNoticeCopy> = {
  network: {
    icon: "wifi-off",
    title: "Couldn’t connect to Ollama.",
    detail: "Check your connection and try again.",
  },
  subscription: {
    icon: "gauge",
    title: "Ollama usage limit reached.",
    detail: "Try again later, or switch to another model.",
  },
  cloud: {
    icon: "circle-alert",
    title: "Couldn’t finish this reply.",
    detail: "Try again, or switch to another model.",
  },
  unknown: {
    icon: "circle-alert",
    title: "Couldn’t finish this reply.",
    detail: "Try again, or switch to another model.",
  },
};

export function getReplyNotice(code: MessageErrorCode | null): ReplyNoticeCopy {
  return NOTICE_COPY[code ?? "unknown"];
}

export interface ToolStatusLine {
  label: string;
  target: string;
}

// web_fetch carries the page URL in `query`; the design names only its domain, so the scheme, path and www are dropped.
export function domainOf(url: string): string {
  const match = /^[a-z][a-z0-9+.-]*:\/\/([^/?#:]+)/i.exec(url.trim());
  const host = match?.[1] ?? url.trim();
  return host.replace(/^www\./i, "");
}

export function toolStatusLine(name: string, query: string): ToolStatusLine {
  if (name === "web_fetch") {
    return { label: "Opening", target: `${domainOf(query)}…` };
  }
  return { label: "Searching the web for", target: `${query}…` };
}

const SECONDS_PER_MINUTE = 60;
const MS_PER_SECOND = 1000;

// "Thought for 8s" / "Thought for 1m 5s"; without a measured span the label falls back to a plain "Thought".
export function thoughtLabel(
  startMs: number | null,
  endMs: number | null,
): string {
  if (startMs === null || endMs === null || endMs < startMs) return "Thought";
  const total = Math.max(1, Math.round((endMs - startMs) / MS_PER_SECOND));
  if (total < SECONDS_PER_MINUTE) return `Thought for ${total}s`;
  const minutes = Math.floor(total / SECONDS_PER_MINUTE);
  const seconds = total % SECONDS_PER_MINUTE;
  return seconds === 0
    ? `Thought for ${minutes}m`
    : `Thought for ${minutes}m ${seconds}s`;
}
