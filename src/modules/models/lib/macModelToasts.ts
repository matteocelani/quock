// The toasts of the Mac's Models window, worded as toastCatalog words the others.

import { tryAgainAction } from "@/lib/hooks/toastCatalog";
import type { ToastOptions } from "@/lib/stores/toast.store";
import type { OllamaPullFailure } from "@/modules/models/stores/ollamaPulls.store";

// A download that finished while its list was not on screen. `onUse` is null for a model that cannot chat.
export function ollamaModelReadyToast(model: string, onUse: (() => void) | null): ToastOptions {
  const title = `${model} is ready`;
  if (onUse === null) return { title, description: "It can't chat, so Quock doesn't list it.", tone: "success" };
  return { title, tone: "success", action: { label: "Use", onPress: onUse } };
}

// A download that stopped while its list was not on screen; `detail` is what its row says.
export function ollamaPullFailedToast(
  model: string,
  failure: OllamaPullFailure | null,
  detail: string,
  { onEditName, onShow }: { onEditName: () => void; onShow: () => void },
): ToastOptions {
  if (failure === "notFound") return { title: detail, tone: "error", action: { label: "Edit Name", onPress: onEditName } };
  return {
    title: `Couldn't download ${model}.`,
    ...(failure === null || failure === "other" ? {} : { description: detail }),
    tone: "error",
    action: { label: "Show", onPress: onShow },
  };
}

export function alreadyUpToDateToast(model: string): ToastOptions {
  return { title: "Already up to date", description: model, tone: "success" };
}

export function unloadFailedToast(model: string, onTryAgain: () => void): ToastOptions {
  return {
    title: `Couldn't unload ${model}.`,
    description: "Try again in a moment.",
    tone: "error",
    action: tryAgainAction(onTryAgain),
  };
}

export function deleteModelFailedToast(model: string, onTryAgain: () => void): ToastOptions {
  return {
    title: `Couldn't delete ${model}.`,
    description: "Try again in a moment.",
    tone: "error",
    action: tryAgainAction(onTryAgain),
  };
}

export function nameCopyFailedToast(onTryAgain: () => void): ToastOptions {
  return {
    title: "Couldn't copy the name.",
    description: "The clipboard isn't available right now.",
    tone: "error",
    action: tryAgainAction(onTryAgain),
  };
}
