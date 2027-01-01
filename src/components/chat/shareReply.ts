// A reply's Share: a share sheet that fails to open toasts, and its Try Again shares the same text once more.

import { replyShareFailedToast } from "@/lib/hooks/systemToasts";
import { shareItems } from "@/lib/mac/shareItems";
import type { ToastOptions } from "@/lib/stores/toast.store";

export function shareReply(text: string, toast: (options: ToastOptions) => void): void {
  shareItems({ message: text }).catch((err: unknown) => {
    console.warn("AssistantMessage: share failed", err);
    toast(replyShareFailedToast((): void => shareReply(text, toast)));
  });
}
