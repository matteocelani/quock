import { useCallback } from "react";
import { macShell } from "@/lib/mac/macShell";
import { useStartChatWith } from "@/modules/chat/hooks/useStartChatWith";
import type { CloudModel } from "@/modules/models/api/models";

// A new chat with this model, asked for from a window or a toast that can be there without the main window.
export function useChatInMainWindow(): (model: CloudModel) => void {
  const startChatWith = useStartChatWith();
  return useCallback(
    (model: CloudModel): void => {
      macShell.openMain();
      startChatWith(model);
    },
    [startChatWith],
  );
}
