// Tells the user an answer finished while Quock was away. iOS only: Android freezes a cached app within seconds, so a
// stream there almost never reaches "complete" in the background, and the module is absent (null) there and in Jest.

import { requireOptionalNativeModule } from "expo";
import { asChatId, type ChatId } from "@/lib/types/ids";
import { useBranchResumeStore } from "@/modules/chat/stores/branchResume.store";

interface AnswerNotificationModule {
  requestPermission: () => Promise<boolean>;
  isAuthorized: () => Promise<boolean>;
  post: (title: string, body: string, chatId: ChatId) => Promise<void>;
  takeReply: () => Promise<string | null>;
  takeOpenedChatId: () => Promise<string | null>;
  addListener: (
    eventName: "onOpenChat",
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
export async function notifyAnswerReady(
  chatId: ChatId,
  chatTitle?: string,
  reply = "",
): Promise<void> {
  try {
    const { title, body } = describeAnswer(chatTitle, reply);
    await native?.post(title, body, chatId);
  } catch (err) {
    console.warn("[chat] answer notification failed:", err);
  }
}

/** The chat whose notification the user tapped, handed out once. Never throws: a lost tap only means no jump. */
export async function takeOpenedChatId(): Promise<ChatId | null> {
  try {
    const chatId = (await native?.takeOpenedChatId()) ?? null;
    if (chatId === null) return null;
    // A Reply typed on the banner opens the chat and sends once the chat is up, the way a branch resumes.
    const reply = (await native?.takeReply()) ?? null;
    if (reply !== null) {
      useBranchResumeStore.getState().set({ chatId: asChatId(chatId), content: reply });
    }
    return asChatId(chatId);
  } catch (err) {
    console.warn("[chat] reading the tapped notification failed:", err);
    return null;
  }
}

/** Fires when a notification is tapped while the app is still running; read the chat with `takeOpenedChatId`. */
export function addOpenedChatListener(listener: () => void): () => void {
  const subscription = native?.addListener("onOpenChat", listener);
  return () => subscription?.remove();
}
