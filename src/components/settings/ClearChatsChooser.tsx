// Clear chats as an action sheet: the two destructive choices first, Cancel apart at the bottom. The sheet is the
// confirmation, so a choice deletes straight away.

import React from "react";
import { Sheet } from "@/components/layout/Sheet";
import { ActionSheet } from "@/components/patterns/ActionSheet";
import { deviceNoun } from "@/lib/device/idiom";
import { formatClearChatsMessage } from "@/modules/settings/lib/settingsSummary";

export interface ClearChatsChooserProps {
  isOpen: boolean;
  mineBytes: number;
  deviceBytes: number;
  onChooseMine: () => void;
  onChooseDevice: () => void;
  onCancel: () => void;
}

// design: 50-settings.html#Settings · clear chats
export function ClearChatsChooser({
  isOpen,
  mineBytes,
  deviceBytes,
  onChooseMine,
  onChooseDevice,
  onCancel,
}: ClearChatsChooserProps): React.ReactElement {
  return (
    <Sheet isOpen={isOpen} onClose={onCancel} snapPoints={[]} layout="bare" isScrimBlurred={false}>
      <ActionSheet
        size="lg"
        title="Clear chats"
        message={formatClearChatsMessage(mineBytes, deviceBytes)}
        actions={[
          { label: "Delete My Chats", tone: "destructive", onPress: onChooseMine, testID: "clear-mine" },
          { label: `Delete All Chats on This ${deviceNoun()}`, tone: "destructive", onPress: onChooseDevice, testID: "clear-device" },
        ]}
        onCancel={onCancel}
        testID="clear-chats-chooser"
        cancelTestID="clear-cancel"
      />
    </Sheet>
  );
}
