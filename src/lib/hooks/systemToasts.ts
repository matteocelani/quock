// Toasts about the system around Quock: a permission, a link, Mail, the clipboard, the share sheet, the notification ask.

import * as Clipboard from "expo-clipboard";
import { Linking } from "react-native";
import { useToastStore, type ToastOptions } from "@/lib/stores/toast.store";
import type { ToastAction } from "@/lib/types/toast";
import { deviceNoun } from "@/lib/device/idiom";
import { tryAgainAction } from "@/lib/hooks/toastCatalog";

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

// The tap already dismissed the toast it sits on, so a refused copy has to say so in a toast of its own.
export function copyAction(
  label: string,
  text: string,
  failedToast: (onTryAgain: () => void) => ToastOptions,
): ToastAction {
  const copy = (): void => {
    Clipboard.setStringAsync(text).catch((err: unknown) => {
      console.warn("[toast] copying failed:", err);
      useToastStore.getState().show(failedToast(copy));
    });
  };
  return { label, onPress: copy };
}

// Settings would not open from Quock; the Home Screen is the way in that is left.
export function settingsFailedToast(): ToastOptions {
  return {
    title: "Couldn't open Settings.",
    description: "Open Settings from the Home Screen.",
    tone: "error",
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

// Photos and Files open outside Quock and need no permission, so a failure is the system's: trying again is the way out.
export function photosFailedToast(onTryAgain: () => void): ToastOptions {
  return systemFailedToast("Couldn't open your photos.", "Photos isn't available right now.", onTryAgain);
}

export function filesFailedToast(onTryAgain: () => void): ToastOptions {
  return systemFailedToast("Couldn't open your files.", "Files isn't available right now.", onTryAgain);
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

// The Mac's own settings, which have no link worth copying.
export function systemSettingsFailedToast(): ToastOptions {
  return { title: "Couldn't open System Settings.", description: "Open it from the Apple menu.", tone: "error" };
}

// A link that would not open: the way out is to copy it and use Safari.
export function linkFailedToast(url: string): ToastOptions {
  return {
    title: "Couldn't open the link.",
    description: "Copy it and open it in Safari.",
    tone: "error",
    action: copyAction("Copy Link", url, linkCopyFailedToast),
  };
}

const CLIPBOARD_UNAVAILABLE = "The clipboard isn't available right now.";
const SHARE_SHEET_UNAVAILABLE = "The share sheet isn't available right now.";

// A copy or share the system refused: nothing left the device, so Try Again runs the same action once more.
function systemFailedToast(title: string, description: string, onTryAgain: () => void): ToastOptions {
  return { title, description, tone: "error", action: tryAgainAction(onTryAgain) };
}

export function photoShareFailedToast(onTryAgain: () => void): ToastOptions {
  return systemFailedToast("Couldn't share the photo.", SHARE_SHEET_UNAVAILABLE, onTryAgain);
}

export function photoCopyFailedToast(onTryAgain: () => void): ToastOptions {
  return systemFailedToast("Couldn't copy the photo.", CLIPBOARD_UNAVAILABLE, onTryAgain);
}

export function photoSaveFailedToast(onTryAgain: () => void): ToastOptions {
  return systemFailedToast("Couldn't save the photo.", "The save panel isn't available right now.", onTryAgain);
}

export function linkCopyFailedToast(onTryAgain: () => void): ToastOptions {
  return systemFailedToast("Couldn't copy the link.", CLIPBOARD_UNAVAILABLE, onTryAgain);
}

export function linkShareFailedToast(onTryAgain: () => void): ToastOptions {
  return systemFailedToast("Couldn't share the link.", SHARE_SHEET_UNAVAILABLE, onTryAgain);
}

function addressCopyFailedToast(onTryAgain: () => void): ToastOptions {
  return systemFailedToast("Couldn't copy the address.", CLIPBOARD_UNAVAILABLE, onTryAgain);
}

export function messageCopyFailedToast(onTryAgain: () => void): ToastOptions {
  return systemFailedToast("Couldn't copy the message.", CLIPBOARD_UNAVAILABLE, onTryAgain);
}

export function messageShareFailedToast(onTryAgain: () => void): ToastOptions {
  return systemFailedToast("Couldn't share the message.", SHARE_SHEET_UNAVAILABLE, onTryAgain);
}

export function replyShareFailedToast(onTryAgain: () => void): ToastOptions {
  return systemFailedToast("Couldn't share the reply.", SHARE_SHEET_UNAVAILABLE, onTryAgain);
}

// Mail has no account to send from: the address goes in the body and on the clipboard.
export function noMailAccountToast(address: string): ToastOptions {
  return {
    title: `No Mail account on this ${deviceNoun()}`,
    description: `Write to ${address}.`,
    tone: "info",
    action: copyAction("Copy Address", address, addressCopyFailedToast),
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
