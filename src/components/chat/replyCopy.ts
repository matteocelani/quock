// Pure copy for the assistant row: failure notices, live tool status and the thinking pill label.

import { MS_PER_SECOND, SECONDS_PER_MINUTE } from "@/lib/constants/magic-numbers";
import type { MessageErrorCode } from "@/lib/db/types";
import {
  APPLE_INTELLIGENCE_LABEL,
  isAppleIntelligenceModel,
} from "@/lib/onDevice/appleIntelligence";
import { siteOf } from "@/modules/chat/lib/sources";

export type ReplyNoticeIcon =
  | "wifi-off"
  | "gauge"
  | "circle-alert"
  | "hourglass"
  | "message-square-warning"
  | "ban";

// What a failure card offers as its way out; the row maps each kind to a handler.
export type ReplyNoticeAction =
  | "tryAgain"
  | "branch"
  | "newChat"
  | "editMessage"
  | "manageModels"
  | "useOnDevice";

export interface ReplyNoticeCopy {
  icon: ReplyNoticeIcon;
  title: string;
  detail: string;
  actions: readonly ReplyNoticeAction[];
}

export interface ReplyNoticeContext {
  // The model that failed, named in the too-long and declined cards.
  model?: string | null;
  // Epoch ms a usage limit lifts, when the API said so.
  resetAt?: number | null;
  // An on-device failure keeps only the cards that can apply there; any other code reads as the unexpected one.
  isOnDevice?: boolean;
  // The usage limit offers a local model only where the phone can run one.
  canUseOnDevice?: boolean;
}

// design: 20-conversation.html#Conversation · unexpected error
const UNEXPECTED: ReplyNoticeCopy = {
  icon: "circle-alert",
  title: "Couldn’t finish this reply.",
  detail: "Try again, or switch to another model.",
  actions: ["tryAgain"],
};

const ON_DEVICE_CODES: ReadonlySet<MessageErrorCode | null> = new Set([
  "tooLong",
  "declined",
  "modelDamaged",
  "lowMemory",
] as const);

// "6:00 PM" in the reader's own clock and format.
export function formatResetTime(resetAt: number): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(resetAt));
}

function nameOf(model: string | null): string {
  if (model === null || model.length === 0) return "this model";
  return isAppleIntelligenceModel(model) ? APPLE_INTELLIGENCE_LABEL : model;
}

// Worded so the user can tell whose side the failure is on; only the glyph is red, the text stays in label colours.
export function getReplyNotice(
  code: MessageErrorCode | null,
  context: ReplyNoticeContext = {},
): ReplyNoticeCopy {
  const { model = null, resetAt = null, isOnDevice = false } = context;
  if (isOnDevice && !ON_DEVICE_CODES.has(code)) return UNEXPECTED;
  const name = nameOf(model);
  switch (code) {
    // design: 20-conversation.html#Conversation · error
    case "network":
      return {
        icon: "wifi-off",
        title: "Couldn’t connect to Ollama.",
        detail: "Check your connection and try again.",
        actions: ["tryAgain"],
      };
    // design: 20-conversation.html#Conversation · usage limit
    case "subscription":
      return {
        icon: "gauge",
        title: "Ollama usage limit reached.",
        detail:
          resetAt !== null
            ? `Resets at ${formatResetTime(resetAt)}.`
            : "Try again later.",
        actions:
          context.canUseOnDevice === false
            ? ["tryAgain"]
            : ["useOnDevice", "tryAgain"],
      };
    // design: 20-conversation.html#Conversation · error rate limit
    case "rateLimited":
      return {
        icon: "hourglass",
        title: "Too many requests.",
        detail: "Try again in a moment.",
        actions: ["tryAgain"],
      };
    // design: 20-conversation.html#Conversation · error too long
    case "tooLong":
      // Older turns already made way on the device, so a new chat cannot help. A document in the message cannot be edited
      // out of it, so Try Again stays for the model picked instead.
      if (isOnDevice) {
        return {
          icon: "message-square-warning",
          title: `This message is too long for ${name}.`,
          detail: "Shorten it, or switch to another model and try again.",
          actions: ["editMessage", "tryAgain"],
        };
      }
      return {
        icon: "message-square-warning",
        title: `This chat is too long for ${name}.`,
        detail: "Branch from an earlier reply, or start a new chat.",
        actions: ["branch", "newChat"],
      };
    // design: 20-conversation.html#Conversation · error declined
    case "declined":
      return {
        icon: "ban",
        title: `${name} declined this request.`,
        detail: "Try rephrasing.",
        actions: ["editMessage"],
      };
    // Trying again reads the same files, so the way out is the models on this device; it stays for once they are back.
    case "modelDamaged":
      return {
        icon: "circle-alert",
        title: `The files of ${name} are damaged.`,
        detail:
          "Remove the model and download it again, or switch to another one.",
        actions: ["manageModels", "tryAgain"],
      };
    case "lowMemory":
      return {
        icon: "circle-alert",
        title: `Not enough free memory for ${name}.`,
        detail:
          "Close other apps or switch to a smaller model, then try again.",
        actions: ["tryAgain"],
      };
    default:
      return UNEXPECTED;
  }
}

export interface ToolStatusLine {
  label: string;
  target: string;
}

// web_fetch carries the page URL in `query`; the design names only its site.
export function toolStatusLine(name: string, query: string): ToolStatusLine {
  if (name === "web_fetch") {
    return { label: "Opening", target: `${siteOf(query)}…` };
  }
  return { label: "Searching the web for", target: `${query}…` };
}

// One on-device model writes for every chat, so the line names the chat it is busy in.
export function engineWaitLine(chatTitle: string | undefined): string {
  if (chatTitle === undefined || chatTitle === "") return "Waiting for the reply in another chat…";
  return `Waiting for the reply in “${chatTitle}”…`;
}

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
