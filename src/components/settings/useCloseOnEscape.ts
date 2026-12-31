// Esc on a hardware keyboard closes what is open over the Settings card first, then the card.

import { useEffect } from "react";
import { dismissNewest } from "@/lib/hooks/useDismissable";
import { onKeyCommand } from "@/modules/chat/lib/composerIntake";

export function useCloseOnEscape(isActive: boolean, onClose: () => void): void {
  useEffect(() => {
    if (!isActive) return;
    return onKeyCommand((command) => {
      if (command === "stopReply" && !dismissNewest()) onClose();
    });
  }, [isActive, onClose]);
}
