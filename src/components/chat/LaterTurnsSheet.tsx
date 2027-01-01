// Action sheet shown before a retry or an edit rewrites an older turn: delete what follows, or branch and keep this chat.

import React, { useEffect, useRef } from "react";
import { ActionSheetPresenter } from "@/components/layout/ActionSheetPresenter";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import { macAlert } from "@/lib/mac/macAlert";
import type { LaterTurnsCopy } from "@/modules/chat/lib/laterTurnsCopy";

export interface LaterTurnsSheetProps {
  isOpen: boolean;
  copy: LaterTurnsCopy;
  onDeleteLater: () => void;
  onBranch: () => void;
  onCancel: () => void;
}

// design: 20-conversation.html#Conversation · retry older reply
export const LaterTurnsSheet = React.memo(function LaterTurnsSheet({
  isOpen,
  copy,
  onDeleteLater,
  onBranch,
  onCancel,
}: LaterTurnsSheetProps): React.ReactElement | null {
  // The Mac asks in a system alert, with the branch as the button Return presses, since it loses nothing.
  const askRef = useRef({ onDeleteLater, onBranch, onCancel });
  askRef.current = { onDeleteLater, onBranch, onCancel };
  useEffect(() => {
    if (!IS_MAC_BUILD || !isOpen) return;
    const cancel = (): void => askRef.current.onCancel();
    macAlert(
      copy.message,
      undefined,
      [
        { text: copy.branchLabel, isPreferred: true, onPress: () => askRef.current.onBranch() },
        { text: copy.deleteLabel, style: "destructive", onPress: () => askRef.current.onDeleteLater() },
        { text: "Cancel", style: "cancel", onPress: cancel },
      ],
      cancel,
    );
  }, [isOpen, copy]);
  if (IS_MAC_BUILD) return null;
  return (
    <ActionSheetPresenter
      isOpen={isOpen}
      message={copy.message}
      actions={[
        { label: copy.deleteLabel, tone: "destructive", onPress: onDeleteLater, testID: "later-turns-delete" },
        { label: copy.branchLabel, onPress: onBranch, testID: "later-turns-branch" },
      ]}
      onCancel={onCancel}
      testID="later-turns-sheet"
      cancelTestID="later-turns-cancel"
    />
  );
});
