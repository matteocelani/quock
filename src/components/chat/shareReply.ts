// A reply's Share: a share sheet that fails to open toasts, and its Try Again shares the same text once more.

import { Share } from "react-native";
import { replyShareFailedToast } from "@/lib/hooks/systemToasts";
import type { ToastOptions } from "@/lib/stores/toast.store";

export function shareReply(text: string, toast: (options: ToastOptions) => void): void {
  Share.share({ message: text }).catch((err: unknown) => {
    console.warn("AssistantMessage: share failed", err);
    toast(replyShareFailedToast((): void => shareReply(text, toast)));
  });
}
