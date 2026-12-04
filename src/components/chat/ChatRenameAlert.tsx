// Rename… from a chat row's menu: the alert with the title ready to edit, riding above the keyboard.

import React from "react";
import { Modal } from "react-native";
import Reanimated, { useAnimatedStyle } from "react-native-reanimated";
import { useReanimatedKeyboardAnimation } from "react-native-keyboard-controller";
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
  const { height: keyboardOffset } = useReanimatedKeyboardAnimation();
  // A margin, not a padding: the dialog fills its parent absolutely, and padding would not move its centre.
  const liftStyle = useAnimatedStyle(() => ({ marginBottom: -keyboardOffset.value }));
  return (
    // Its own window: an alert is centred on the display, not inside the drawer.
    <Modal visible={isVisible} transparent animationType="fade" statusBarTranslucent>
      <Reanimated.View className="flex-1" style={liftStyle}>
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
      </Reanimated.View>
    </Modal>
  );
}
