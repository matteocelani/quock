// Action sheet shown before a retry or an edit rewrites an older turn: delete what follows, or branch and keep this chat.

import React from "react";
import { Sheet } from "@/components/layout/Sheet";
import { ActionSheet } from "@/components/patterns/ActionSheet";
import type { LaterTurnsCopy } from "@/modules/chat/lib/laterTurnsCopy";

export interface LaterTurnsSheetProps {
  visible: boolean;
  copy: LaterTurnsCopy;
  onDeleteLater: () => void;
  onBranch: () => void;
  onCancel: () => void;
}

// design: 20-conversation.html#Conversation · retry older reply
export function LaterTurnsSheet({
  visible,
  copy,
  onDeleteLater,
  onBranch,
  onCancel,
}: LaterTurnsSheetProps): React.ReactElement {
  return (
    <Sheet isOpen={visible} onClose={onCancel} snapPoints={[]} layout="bare" isScrimBlurred={false}>
      <ActionSheet
        message={copy.message}
        actions={[
          { label: copy.deleteLabel, tone: "destructive", onPress: onDeleteLater, testID: "later-turns-delete" },
          { label: copy.branchLabel, onPress: onBranch, testID: "later-turns-branch" },
        ]}
        onCancel={onCancel}
        testID="later-turns-sheet"
        cancelTestID="later-turns-cancel"
      />
    </Sheet>
  );
}
