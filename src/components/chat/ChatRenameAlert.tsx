// Rename… from a chat row's menu: the alert with the title ready to edit, riding above the keyboard.

import React from "react";
import { Presenter } from "@/components/layout/Presenter";
import { ConfirmDialog } from "@/components/patterns/ConfirmDialog";

export interface ChatRenameAlertProps {
  isVisible: boolean;
  value: string;
  onChangeValue: (value: string) => void;
  // Rename stays off while the field is empty.
  isConfirmDisabled: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

// design: 40-chats.html#Chats · rename
export function ChatRenameAlert({
  isVisible,
  value,
  onChangeValue,
  isConfirmDisabled,
  onConfirm,
  onCancel,
}: ChatRenameAlertProps): React.ReactElement {
  return (
    // Its own window: an alert is centred on the display, not inside the drawer.
    <Presenter isOpen={isVisible} onRequestClose={onCancel} animation="fade">
      <ConfirmDialog
        isOpen={isVisible}
        title="Rename Chat"
        confirmLabel="Rename"
        isConfirmDisabled={isConfirmDisabled}
        inputValue={value}
        onChangeInput={onChangeValue}
        inputPlaceholder="Chat title"
        isSubmitOnDone
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    </Presenter>
  );
}
