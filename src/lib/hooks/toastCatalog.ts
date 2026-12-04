// The toasts that more than one place shows, worded as design/v2/65-toasts.html words them: failures read
// "Couldn't {verb} {object}." with the reason in the body, and the action is a specific verb in Title Case.

import * as Clipboard from "expo-clipboard";
import { Linking } from "react-native";
import type { ToastAction, ToastOptions } from "@/lib/stores/toast.store";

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

export function cameraDeniedToast(): ToastOptions {
  return {
    title: "Camera access is off",
    description: "Allow it in Settings to take photos.",
    tone: "info",
    action: openSettingsAction(),
  };
}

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
    title: "No Mail account on this iPhone",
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

export type ChatChange = "delete" | "rename" | "pin" | "unpin";

// A change to one chat that never reached the database: the reason is the device, the way out is to try again.
export function chatChangeFailedToast(change: ChatChange, onRetry: () => void): ToastOptions {
  return {
    title: `Couldn't ${change} the chat.`,
    description: "Quock couldn't save the change on this iPhone.",
    tone: "error",
    action: { label: "Try Again", onPress: onRetry },
  };
}
