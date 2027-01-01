// What a failed reply says in the Mac's thread and what it offers. Ollama's own error text is never shown: it may hold
// a link to a plan page.

import type { LucideIcon } from "lucide-react-native";
import { getReplyNotice, type ReplyNoticeIcon } from "@/components/chat/replyCopy";
import { BYTES_PER_GB } from "@/lib/constants/magic-numbers";
import type { RunDetail } from "@/lib/db/messageExtrasRepository";
import type { MessageErrorCode } from "@/lib/db/types";
import { formatModelName } from "@/modules/models/lib/formatModelName";
import { formatModelBytes } from "@/modules/models/lib/localModels";

export type MacNoticeAction =
  | "tryAgain"
  | "signIn"
  | "reviewConsent"
  | "switchAccount"
  | "openOllama"
  | "openSettings"
  | "chooseLocal"
  | "chooseOther"
  | "unload"
  | "download"
  | "downloadAgain"
  | "branch"
  | "newChat"
  | "editMessage";

export const MAC_NOTICE_LABELS: Record<MacNoticeAction, string> = {
  tryAgain: "Try Again",
  signIn: "Sign In…",
  reviewConsent: "Review…",
  switchAccount: "Switch Account…",
  openOllama: "Open Ollama",
  openSettings: "Open Settings",
  chooseLocal: "Choose a Model on This Mac",
  chooseOther: "Choose Another Model",
  unload: "Unload It and Try Again",
  download: "Download",
  downloadAgain: "Download Again",
  branch: "Branch",
  newChat: "New Chat",
  editMessage: "Edit Message",
};

export interface MacReplyNoticeCopy {
  icon: ReplyNoticeIcon | "circle-user";
  title: string;
  detail?: string;
  actions: readonly MacNoticeAction[];
  // Long buttons go under the words at any width.
  isStacked?: boolean;
}

export type MacNoticeIcons = Record<MacReplyNoticeCopy["icon"], LucideIcon>;

export interface MacReplyNoticeContext {
  model: string | null;
  // The model runs on this Mac, in place of Ollama Cloud.
  isLocal: boolean;
  resetAt: number | null;
  detail?: RunDetail;
  isOllamaRunning: boolean;
  ollamaVersion: string | null;
  // Another model held in memory, which can be let go to make room.
  loaded: { model: string; memoryBytes: number } | null;
  // The model this reply lacked is here again.
  isModelBack: boolean;
}

function gigabytes(bytes: number): string {
  return `${(bytes / BYTES_PER_GB).toFixed(1)} GB`;
}

function memoryDetail({ detail, loaded }: MacReplyNoticeContext): string {
  const { neededBytes, availableBytes } = detail ?? {};
  return [
    neededBytes !== undefined && availableBytes !== undefined
      ? `It needs ${gigabytes(neededBytes)} and ${gigabytes(availableBytes)} is available.`
      : null,
    loaded !== null ? `${formatModelName(loaded.model)} is using ${formatModelBytes(loaded.memoryBytes)}.` : null,
    "Close other apps, or choose a smaller model.",
  ]
    .filter((sentence) => sentence !== null)
    .join(" ");
}

function stoppedNotice(isRunning: boolean): MacReplyNoticeCopy {
  return {
    icon: "circle-alert",
    title: "Ollama stopped before answering.",
    detail: "Your message is saved.",
    actions: [isRunning ? "tryAgain" : "openOllama"],
  };
}

export function macReplyNotice(code: MessageErrorCode | null, context: MacReplyNoticeContext): MacReplyNoticeCopy {
  const { model, isLocal, resetAt, detail, ollamaVersion, loaded, isModelBack } = context;
  const hasModel = model !== null && model.length > 0;
  const name = hasModel ? formatModelName(model) : "this model";
  const subject = hasModel ? name : "This model";
  // What both builds say alike; its buttons are only these five, and the phone's model list is not one of them.
  const shared = (): MacReplyNoticeCopy => {
    const { actions, ...words } = getReplyNotice(code, { model, resetAt });
    return { ...words, actions: actions.filter((action) => action !== "useOnDevice" && action !== "manageModels") };
  };
  if (detail?.neededVersion !== undefined) {
    const has = ollamaVersion === null ? "" : ` This Mac has ${ollamaVersion}.`;
    return { icon: "circle-alert", title: `Needs Ollama ${detail.neededVersion} or later.${has}`, actions: ["openOllama"] };
  }
  switch (code) {
    case "signedOut":
      return { icon: "circle-user", title: "You're signed out of Ollama.", detail: "Sign in, then try again.", actions: ["signIn"] };
    case "noConsent":
      return {
        icon: "circle-alert",
        title: `${subject} runs on Ollama Cloud.`,
        detail: "Review what is sent there, or choose a model on this Mac.",
        actions: ["reviewConsent"],
      };
    case "accountChanged":
      return {
        icon: "circle-user",
        title: "Ollama is signed in to a different account.",
        detail: "Switch to it, or choose a model on this Mac.",
        actions: ["switchAccount"],
      };
    case "network":
      if (isLocal) return stoppedNotice(context.isOllamaRunning);
      return {
        icon: "wifi-off",
        title: "Couldn't reach Ollama Cloud.",
        detail: "Check your connection. Models on this Mac still work.",
        actions: ["tryAgain"],
      };
    case "subscription":
      return { ...shared(), actions: ["chooseLocal", "tryAgain"] };
    case "tooLong":
      if (!isLocal) return shared();
      return {
        icon: "message-square-warning",
        title: `This message is too long for ${name}.`,
        detail: "Shorten it, or switch to another model and try again.",
        actions: ["editMessage", "tryAgain"],
      };
    case "ollamaStopped":
      return stoppedNotice(context.isOllamaRunning);
    case "ollamaBusy":
      return { icon: "hourglass", title: "Ollama is busy.", detail: "Try again in a moment.", actions: ["tryAgain"] };
    case "ollamaRefused":
      return {
        icon: "circle-alert",
        title: "Ollama refused the connection.",
        detail: "Another app may be using Ollama's address. Check it in Settings.",
        actions: ["openSettings"],
      };
    case "cloudOff":
      return {
        icon: "circle-alert",
        title: "Cloud is turned off in Ollama.",
        detail: "Turn it on there, or choose a model on this Mac.",
        actions: ["openOllama"],
      };
    case "runnerStopped":
      return {
        icon: "circle-alert",
        title: `${subject} stopped unexpectedly.`,
        detail: "This Mac may be low on memory.",
        actions: ["tryAgain", "chooseOther"],
      };
    case "lowMemory":
      return {
        icon: "circle-alert",
        title: `Not enough memory for ${name}.`,
        detail: memoryDetail(context),
        actions: loaded === null ? ["chooseOther", "tryAgain"] : ["unload", "chooseOther", "tryAgain"],
        isStacked: loaded !== null || detail?.neededBytes !== undefined,
      };
    case "modelMissing":
      if (!isLocal) {
        return { icon: "circle-alert", title: `${subject} isn't in Ollama Cloud anymore.`, actions: ["chooseOther"] };
      }
      return {
        icon: "circle-alert",
        title: `${subject} isn't on this Mac anymore.`,
        actions: [isModelBack ? "tryAgain" : "download", "chooseOther"],
      };
    case "modelOutdated":
      return {
        icon: "circle-alert",
        title: `${subject} needs to be downloaded again.`,
        detail: "This version of Ollama can't open the old files.",
        actions: [isModelBack ? "tryAgain" : "downloadAgain"],
      };
    default:
      return shared();
  }
}
