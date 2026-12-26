// What the check before a download says when no download can start.

import { deviceNoun } from "@/lib/device/idiom";
import { tryAgainAction } from "@/lib/hooks/toastCatalog";
import type { ToastOptions } from "@/lib/stores/toast.store";

// No such build, or none this device can hold right now: the engine does not say which, so neither does the toast.
export function modelUnavailableToast(model: string): ToastOptions {
  return {
    title: `Couldn't download ${model}.`,
    description: `Ollama may have removed it, or this ${deviceNoun()} can't run it right now.`,
    tone: "error",
  };
}

// The check never got an answer.
export function modelCheckFailedToast(
  model: string,
  onTryAgain: () => void,
): ToastOptions {
  return {
    title: `Couldn't download ${model}.`,
    description: "Check your connection, then try again.",
    tone: "error",
    action: tryAgainAction(onTryAgain),
  };
}
