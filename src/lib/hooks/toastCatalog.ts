// design: 65-toasts.html#Toasts · catalog
// The app's toast wording, as design/v2/65-toasts.html words it: failures read
// "Couldn't {verb} {object}." with the reason in the body, and the action is a specific verb in Title Case.

import type { ToastOptions } from "@/lib/stores/toast.store";
import type { ToastAction } from "@/lib/types/toast";
import { deviceNoun } from "@/lib/device/idiom";
import { MEMORY_FACT_MAX_CHARS } from "@/lib/constants/magic-numbers";

export function signOutFailedToast(onRetry: () => void): ToastOptions {
  return {
    title: "Couldn't sign out.",
    description: "Check your connection, then try again.",
    tone: "error",
    action: { label: "Try Again", onPress: onRetry },
  };
}

export function tryAgainAction(onPress: () => void): ToastAction {
  return { label: "Try Again", onPress };
}

// A send that failed before streaming: its text and attachments are back in the composer.
export function sendFailedToast(onTryAgain: () => void): ToastOptions {
  return {
    title: "Couldn't send.",
    description: "Check your connection. Your text is back in the composer.",
    tone: "error",
    action: tryAgainAction(onTryAgain),
  };
}

// Deep Dive or Search the Web on a selection: nothing went to the composer, so Try Again sends the same turn.
export function excerptSendFailedToast(onTryAgain: () => void): ToastOptions {
  return {
    title: "Couldn't send.",
    description: "Check your connection, then try again.",
    tone: "error",
    action: tryAgainAction(onTryAgain),
  };
}

export function retryFailedToast(onTryAgain: () => void): ToastOptions {
  return {
    title: "Couldn't retry this reply.",
    description: "Check your connection, then try again.",
    tone: "error",
    action: tryAgainAction(onTryAgain),
  };
}

export function editFailedToast(onTryAgain: () => void, isBackInComposer = true): ToastOptions {
  return {
    title: "Couldn't send your edit.",
    description: isBackInComposer
      ? "Check your connection. Your edit is back in the composer."
      : "Check your connection, then try again.",
    tone: "error",
    action: tryAgainAction(onTryAgain),
  };
}

// Lands as the send starts; the sent tile keeps a lasting "Trimmed" tag, so the toast can leave.
// design: 65-toasts.html#Toasts · PDF trimmed
export function documentTrimmedToast(): ToastOptions {
  return {
    title: "Document trimmed",
    description: "Too much text to send in full; the newest parts were kept.",
    tone: "warning",
  };
}

const SAVE_FAILED = `Quock couldn't save the change on this ${deviceNoun()}.`;

// A refused tap is info: the slots are full, and the body says how to make room.
export function attachLimitToast(kind: "images" | "files", limit: number): ToastOptions {
  return {
    title: `You can attach up to ${limit} ${kind}`,
    description: "Remove one to add another.",
    tone: "info",
    haptic: "warning",
  };
}

// A pick with more files than slots left, or with files that could not be read: what was lost, and why.
export function partialAttachToast(attached: number, picked: number, isOverCap: boolean, limit: number): ToastOptions {
  return {
    title: `Only ${attached} of ${picked} files attached`,
    description: isOverCap ? `A message carries up to ${limit} attachments.` : "Some files couldn't be read.",
    tone: "warning",
  };
}

export function stopSharingFailedToast(onTryAgain: () => void): ToastOptions {
  return {
    title: "Couldn't stop sharing.",
    description: "Check your connection, then try again.",
    tone: "error",
    action: tryAgainAction(onTryAgain),
  };
}

export function notifyFailedToast(onTryAgain: () => void): ToastOptions {
  return {
    title: "Couldn't turn on notifications.",
    description: "Try again in a moment.",
    tone: "error",
    action: tryAgainAction(onTryAgain),
  };
}

// An on-device download that finished while the person was elsewhere.
export function modelReadyToast(model: string, sizeLabel: string, onUse: () => void): ToastOptions {
  return {
    title: `${model} is ready`,
    description: `${sizeLabel} · works offline`,
    tone: "success",
    action: { label: "Use", onPress: onUse },
  };
}

export function photoPrepareFailedToast(filename: string): ToastOptions {
  return { title: `Couldn't add ${filename}.`, description: "Choose it again to try once more.", tone: "error" };
}

export function factForgottenToast(onUndo: () => void): ToastOptions {
  return { title: "Fact forgotten", tone: "success", action: { label: "Undo", onPress: onUndo } };
}

export function factChangeFailedToast(verb: "forget" | "save", object: string, onTryAgain: () => void): ToastOptions {
  return {
    title: `Couldn't ${verb} ${object}.`,
    description: SAVE_FAILED,
    tone: "error",
    action: tryAgainAction(onTryAgain),
  };
}

// The Memory page could not read the stored facts, so its empty list would otherwise read as "nothing remembered".
export function factsLoadFailedToast(onTryAgain: () => void): ToastOptions {
  return {
    title: "Couldn't load your facts.",
    description: `Quock couldn't read them on this ${deviceNoun()}.`,
    tone: "error",
    action: tryAgainAction(onTryAgain),
  };
}

// Share on a chat whose turns hold no text (photos only): a refused tap, so info.
export function nothingToShareToast(): ToastOptions {
  return { title: "Nothing to share yet", description: "This chat has no text to share.", tone: "info" };
}

// Any 401 signs out on this device and lands on Welcome; the warning says why.
export function sessionExpiredToast(): ToastOptions {
  return { title: "Session expired", description: "Sign in again to use cloud models.", tone: "warning" };
}

// Delete Chat acts at once; Undo stays for 6 s.
export function chatDeletedToast(onUndo: () => void): ToastOptions {
  return { title: "Chat deleted", tone: "success", action: { label: "Undo", onPress: onUndo } };
}

export function copyFailedToast(onTryAgain: () => void): ToastOptions {
  return {
    title: "Couldn't copy the reply.",
    description: "The clipboard isn't available right now.",
    tone: "error",
    action: tryAgainAction(onTryAgain),
  };
}

export function factCopyFailedToast(onTryAgain: () => void): ToastOptions {
  return {
    title: "Couldn't copy the fact.",
    description: "The clipboard isn't available right now.",
    tone: "error",
    action: tryAgainAction(onTryAgain),
  };
}

// Share whose transcript could not be read or whose share sheet would not open: nothing left the device.
export function shareFailedToast(onTryAgain: () => void): ToastOptions {
  return {
    title: "Couldn't share the chat.",
    description: "The share sheet isn't available right now.",
    tone: "error",
    action: tryAgainAction(onTryAgain),
  };
}

// Branch tapped: the person lands in the new branch, and the toast leads back.
export function branchReadyToast(branchTitle: string, onOpenOriginal: () => void): ToastOptions {
  return {
    title: "Branch ready",
    description: branchTitle,
    tone: "success",
    action: { label: "Open Original", onPress: onOpenOriginal },
  };
}

// The branch finished after the person left the chat it came from.
export function branchReadyElsewhereToast(onOpen: () => void): ToastOptions {
  return { title: "Branch ready", description: "It's at the top of your chats.", tone: "info", action: { label: "Open", onPress: onOpen } };
}

export function branchFailedToast(onTryAgain: () => void): ToastOptions {
  return {
    title: "Couldn't create the branch.",
    description: `This ${deviceNoun()} may be low on storage.`,
    tone: "error",
    action: tryAgainAction(onTryAgain),
  };
}

// The body is the engine's own reason ("It's still loading. Try again in a moment.").
export function removeModelFailedToast(model: string, reason: string, onTryAgain: () => void): ToastOptions {
  return { title: `Couldn't remove ${model}.`, description: reason, tone: "error", action: tryAgainAction(onTryAgain) };
}

export type ChatChange = "delete" | "rename" | "pin" | "unpin";

// A change to one chat that never reached the database: the reason is the device, the way out is to try again.
export function chatChangeFailedToast(change: ChatChange, onRetry: () => void): ToastOptions {
  return {
    title: `Couldn't ${change} the chat.`,
    description: SAVE_FAILED,
    tone: "error",
    action: { label: "Try Again", onPress: onRetry },
  };
}

// Either Clear All Chats choice that never reached the database; Try Again re-runs the same choice.
export function clearChatsFailedToast(onTryAgain: () => void): ToastOptions {
  return {
    title: "Couldn't delete your chats.",
    description: SAVE_FAILED,
    tone: "error",
    action: tryAgainAction(onTryAgain),
  };
}

// A sign-in that could not move the chats made without an account; Try Again runs the move once more.
export function adoptLocalChatsFailedToast(onTryAgain: () => void): ToastOptions {
  return { title: "Couldn't move your chats to this account.", description: SAVE_FAILED, tone: "error", action: tryAgainAction(onTryAgain) };
}

export function adoptLocalMemoryFailedToast(onTryAgain: () => void): ToastOptions {
  return { title: "Couldn't move your memory to this account.", description: SAVE_FAILED, tone: "error", action: tryAgainAction(onTryAgain) };
}

// A toast's Use that never reached the chat: the header already went back to the model it had.
export function switchModelFailedToast(model: string, onTryAgain: () => void): ToastOptions {
  return { title: `Couldn't switch to ${model}.`, description: SAVE_FAILED, tone: "error", action: tryAgainAction(onTryAgain) };
}

export function versionSwitchFailedToast(onTryAgain: () => void): ToastOptions {
  return { title: "Couldn't show that version.", description: SAVE_FAILED, tone: "error", action: tryAgainAction(onTryAgain) };
}

// No such build, or none this device can hold right now: the engine does not say which, so neither does the toast.
export function modelUnavailableToast(model: string): ToastOptions {
  return { title: `Couldn't download ${model}.`, description: `Ollama may have removed it, or this ${deviceNoun()} can't run it right now.`, tone: "error" };
}

// The check before a download never got an answer.
export function modelCheckFailedToast(model: string, onTryAgain: () => void): ToastOptions {
  return { title: `Couldn't download ${model}.`, description: "Check your connection, then try again.", tone: "error", action: tryAgainAction(onTryAgain) };
}

// The row is back to downloading: the engine kept going, so Try Again asks it to stop once more.
export function pauseDownloadFailedToast(model: string, onTryAgain: () => void): ToastOptions {
  return { title: `Couldn't pause ${model}.`, description: "Try again in a moment.", tone: "error", action: tryAgainAction(onTryAgain) };
}

export function cancelDownloadFailedToast(model: string, onTryAgain: () => void): ToastOptions {
  return { title: `Couldn't cancel ${model}.`, description: "Try again in a moment.", tone: "error", action: tryAgainAction(onTryAgain) };
}

// Why checkTypedFact (settings/lib/memoryFacts) refused a typed fact.
export type FactRefusal = "empty" | "tooLong" | "secret" | "duplicate";

const FACT_REFUSALS: Record<FactRefusal, string> = {
  empty: "Type a fact first.",
  tooLong: `Facts can be up to ${MEMORY_FACT_MAX_CHARS} characters.`,
  secret: "That looks like a number or a key, so it isn't saved.",
  duplicate: "That fact is already remembered.",
};

export function factRefusedToast(reason: FactRefusal): ToastOptions {
  return { title: FACT_REFUSALS[reason], tone: "warning" };
}

// The AI-data reset that failed before consent was cleared; Try Again reruns it.
export function deleteAllDataFailedToast(onTryAgain: () => void): ToastOptions {
  return {
    title: "Couldn't delete all data.",
    description: "Check your connection, then try again.",
    tone: "error",
    action: tryAgainAction(onTryAgain),
  };
}
