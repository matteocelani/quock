// design: 65-toasts.html#Toasts · catalog
// The app's toast wording, as design/v2/65-toasts.html words it: failures read
// "Couldn't {verb} {object}." with the reason in the body, and the action is a specific verb in Title Case.

import * as Clipboard from "expo-clipboard";
import { Linking } from "react-native";
import type { ToastAction, ToastOptions } from "@/lib/stores/toast.store";
import { deviceNoun } from "@/lib/device/idiom";

// iOS asks for a permission once; after a no, Settings is the one way back.
export function openSettingsAction(): ToastAction {
  return {
    label: "Open Settings",
    onPress: (): void => {
      Linking.openSettings().catch((err: unknown) => {
        console.warn("[toast] opening iOS Settings failed:", err);
      });
    },
  };
}

export function copyAction(label: string, text: string): ToastAction {
  return {
    label,
    onPress: (): void => {
      Clipboard.setStringAsync(text).catch((err: unknown) => {
        console.warn("[toast] copying failed:", err);
      });
    },
  };
}

// design: 70-system.html#System · camera denied
export function cameraDeniedToast(): ToastOptions {
  return {
    title: "Camera access is off",
    description: "Allow it in Settings to take photos.",
    tone: "info",
    action: openSettingsAction(),
  };
}

// The camera would not open or its photo could not be read; access itself is on (that case is cameraDeniedToast).
export function cameraFailedToast(onTryAgain: () => void): ToastOptions {
  return {
    title: "Couldn't open the camera.",
    description: "The camera isn't available right now.",
    tone: "error",
    action: tryAgainAction(onTryAgain),
  };
}

// design: 70-system.html#System · notifications denied
export function notificationsDeniedToast(): ToastOptions {
  return {
    title: "Notifications are off for Quock",
    description: "Allow them in Settings to hear when a reply finishes.",
    tone: "info",
    action: openSettingsAction(),
  };
}

// A link that would not open: the way out is to copy it and use Safari.
export function linkFailedToast(url: string): ToastOptions {
  return {
    title: "Couldn't open the link.",
    description: "Copy it and open it in Safari.",
    tone: "error",
    action: copyAction("Copy Link", url),
  };
}

// Mail has no account to send from: the address goes in the body and on the clipboard.
export function noMailAccountToast(address: string): ToastOptions {
  return {
    title: `No Mail account on this ${deviceNoun()}`,
    description: `Write to ${address}.`,
    tone: "info",
    action: copyAction("Copy Address", address),
  };
}

export function signOutFailedToast(onRetry: () => void): ToastOptions {
  return {
    title: "Couldn't sign out.",
    description: "Check your connection, then try again.",
    tone: "error",
    action: { label: "Try Again", onPress: onRetry },
  };
}

// design: 70-system.html#System · notify ask
export function notifyAskToast(
  chatTitle: string,
  onNotify: () => void,
): ToastOptions {
  return {
    title: "Notify you when replies finish?",
    description: `“${chatTitle}” is still replying.`,
    tone: "info",
    icon: "bellRing",
    action: { label: "Notify Me", onPress: onNotify },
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

export function editFailedToast(onTryAgain: () => void): ToastOptions {
  return {
    title: "Couldn't send your edit.",
    description: "Check your connection. Your edit is back in the composer.",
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

// Share on a chat whose turns hold no text (photos only): a refused tap, so info.
export function nothingToShareToast(): ToastOptions {
  return { title: "Nothing to share yet", description: "This chat has no text to share.", tone: "info" };
}

// Any 401 signs out on this iPhone and lands on Welcome; the warning says why.
export function sessionExpiredToast(): ToastOptions {
  return { title: "Session expired", description: "Sign in again to use cloud models.", tone: "warning" };
}

// Delete Chat acts at once; Undo stays for 6 s.
export function chatDeletedToast(onUndo: () => void): ToastOptions {
  return { title: "Chat deleted", tone: "success", action: { label: "Undo", onPress: onUndo } };
}

export function continueFailedToast(onTryAgain: () => void): ToastOptions {
  return {
    title: "Couldn't continue this reply.",
    description: "Check your connection, then try again.",
    tone: "error",
    action: tryAgainAction(onTryAgain),
  };
}

export function copyFailedToast(onTryAgain: () => void): ToastOptions {
  return {
    title: "Couldn't copy the reply.",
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
