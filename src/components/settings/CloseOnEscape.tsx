// Esc on a hardware keyboard closes the Settings card, but never from under a sheet opened over it.

import { useEffect } from "react";
import { useIsSheetPresented } from "@/components/layout/OverlayHost";
import { onKeyCommand } from "@/modules/chat/lib/composerIntake";

interface CloseOnEscapeProps {
  onClose: () => void;
}

// A component, not a hook: it reads the overlay host inside the card, below the route that renders it.
export function CloseOnEscape({ onClose }: CloseOnEscapeProps): null {
  const isUnderSheet = useIsSheetPresented();
  useEffect(
    () =>
      onKeyCommand((command) => {
        if (command === "stopReply" && !isUnderSheet) onClose();
      }),
    [isUnderSheet, onClose],
  );
  return null;
}
