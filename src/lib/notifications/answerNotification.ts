// Tells the user an answer finished while Quock was away. iOS only: Android freezes a cached app within seconds, so a
// stream there almost never reaches "complete" in the background, and the module is absent (null) there and in Jest.

import { requireOptionalNativeModule } from "expo";
import { asChatId, asMessageId, type ChatId, type MessageId } from "@/lib/types/ids";

interface OpenedAnswer {
  chatId: string;
  // Absent on a banner posted by a build before replies were keyed by message.
  messageId?: string;
}

interface TypedReply {
  chatId: string;
  text: string;
}

interface AnswerNotificationModule {
  requestPermission: () => Promise<boolean>;
  isAuthorized: () => Promise<boolean>;
  // Optional only for dev builds made before them: runtimeVersion follows the app version, so no 0.2.x binary runs this JS.
  post: (title: string, body: string, chatId: ChatId) => Promise<void>;
  postAnswer?: (title: string, body: string, chatId: ChatId, messageId: string) => Promise<void>;
  takeOpenedAnswer?: () => Promise<OpenedAnswer | null>;
  takeOpenedChatId: () => Promise<string | null>;
  takeReplies?: () => Promise<TypedReply[]>;
  forgetAnswers?: (chatIds: readonly ChatId[] | null) => Promise<void>;
  addListener: (
    eventName: "onOpenChat" | "onReply",
    listener: () => void,
  ) => {
    remove: () => void;
  };
}

const FALLBACK_TITLE = "Quock";
const FALLBACK_BODY = "Your answer is ready.";
// Longer than two lines of banner; iOS cuts it there, this only keeps the payload small.
const BODY_MAX_CHARS = 180;

/** The banner as the design draws it: the chat's title, then the first line of the reply without its markdown marks. */
export function describeAnswer(
  chatTitle: string | undefined,
  reply: string,
): { title: string; body: string } {
  const firstLine =
    reply
      .split("\n")
      .map((line) =>
        line.replace(/^[\s#>*\-]+/, "").replace(/[*_`]/g, "").trim(),
      )
      .find((line) => line.length > 0) ?? "";
  const title = chatTitle?.trim() ?? "";
  return {
    title: title === "" ? FALLBACK_TITLE : title,
    body: firstLine === "" ? FALLBACK_BODY : firstLine.slice(0, BODY_MAX_CHARS),
  };
}

const native =
  requireOptionalNativeModule<AnswerNotificationModule>("AnswerNotification");

/** False where the native module is not built, so the setting can hide instead of offering a switch that does nothing. */
export const isAnswerNotificationSupported = native !== null;

/** Asks iOS once; a later denial in iOS Settings is answered without a prompt. */
export async function requestAnswerNotificationPermission(): Promise<boolean> {
  if (native === null) return false;
  return native.requestPermission();
}

/** Whether iOS would show a banner right now; the user can revoke it in iOS Settings behind Quock's back. */
export async function hasAnswerNotificationPermission(): Promise<boolean> {
  if (native === null) return false;
  return native.isAuthorized();
}

/** Never throws: a lost banner must not turn a finished answer into a failed one. */
// design: 70-system.html#System · answer notification
export async function notifyAnswerReady(
  chatId: ChatId,
  messageId: MessageId,
  chatTitle?: string,
  reply = "",
): Promise<void> {
  try {
    const { title, body } = describeAnswer(chatTitle, reply);
    // Keyed by reply, so a chat with several finished answers stacks under its thread instead of replacing one.
    if (native?.postAnswer !== undefined) await native.postAnswer(title, body, chatId, String(messageId));
    else await native?.post(title, body, chatId);
  } catch (err) {
    console.warn("[chat] answer notification failed:", err);
  }
}

export interface OpenedChat {
  chatId: ChatId;
  // The reply the banner announced; the chat opens at it.
  messageId: MessageId | null;
}

function toMessageId(raw: string | undefined): MessageId | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? asMessageId(id) : null;
}

/** The answer whose notification the user tapped, handed out once. Never throws: a lost tap only means no jump. */
export async function takeOpenedChat(): Promise<OpenedChat | null> {
  try {
    if (native?.takeOpenedAnswer === undefined) {
      const chatId = (await native?.takeOpenedChatId()) ?? null;
      return chatId === null ? null : { chatId: asChatId(chatId), messageId: null };
    }
    const opened = await native.takeOpenedAnswer();
    if (opened === null) return null;
    return { chatId: asChatId(opened.chatId), messageId: toMessageId(opened.messageId) };
  } catch (err) {
    console.warn("[chat] reading the tapped notification failed:", err);
    return null;
  }
}

/** Fires when a notification is tapped while the app is still running; read the chat with `takeOpenedChat`. */
export function addOpenedChatListener(listener: () => void): () => void {
  const subscription = native?.addListener("onOpenChat", listener);
  return () => subscription?.remove();
}

export interface NotificationReply {
  chatId: ChatId;
  text: string;
}

/** What was typed into Reply on a banner, oldest first, handed out once. Never throws: native keeps nothing it gave. */
export async function takeNotificationReplies(): Promise<NotificationReply[]> {
  try {
    const replies = (await native?.takeReplies?.()) ?? [];
    return replies
      .filter((r) => r.chatId !== "" && r.text.trim() !== "")
      .map((r) => ({ chatId: asChatId(r.chatId), text: r.text }));
  } catch (err) {
    console.warn("[chat] reading the notification replies failed:", err);
    return [];
  }
}

/** Fires when Reply is sent from a banner while Quock is running, in front or not; read it with `takeNotificationReplies`. */
export function addReplyListener(listener: () => void): () => void {
  const subscription = native?.addListener("onReply", listener);
  return () => subscription?.remove();
}

/** Takes the banners still listed away, and the replies typed on them that nothing has sent yet: these chats', or all. */
export async function forgetAnswers(chatIds?: readonly ChatId[]): Promise<void> {
  await native?.forgetAnswers?.(chatIds ?? null);
}
