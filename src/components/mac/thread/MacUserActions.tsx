import React from "react";
import Check from "lucide-react-native/icons/check";
import Copy from "lucide-react-native/icons/copy";
import Pencil from "lucide-react-native/icons/pencil";
import { MacIconButton } from "@/components/mac/MacIconButton";
import { MacActionRow } from "@/components/mac/thread/MacActionRow";
import { Text } from "@/components/ui/Text";
import { macThread } from "@/lib/design/tokens/components/macThread";
import { ReadingScaleContext } from "@/lib/device/readingScale";

export interface MacUserActionsProps {
  // "Web search · Thinking", how the message was sent; empty when it was sent plainly.
  info: string;
  isCopied: boolean;
  onCopy: () => void;
  // Absent where the message cannot be edited at all.
  onEdit?: () => void;
  isEditDisabled: boolean;
}

// design: 20-conversation.mac.html#Mac · Conversation · hover
export function MacUserActions({ info, isCopied, onCopy, onEdit, isEditDisabled }: MacUserActionsProps): React.ReactElement {
  return (
    <ReadingScaleContext.Provider value={1}>
      <MacActionRow side="user" testID="user-message-actions">
        {info !== "" ? (
          <Text variant="callout" tone="muted" style={{ marginRight: macThread.actions.infoAfter }}>
            {info}
          </Text>
        ) : null}
        <MacIconButton
          icon={isCopied ? Check : Copy}
          label={isCopied ? "Copied" : "Copy message"}
          tooltip="Copy"
          isOn={isCopied}
          onPress={onCopy}
          testID="user-message-copy"
        />
        {onEdit !== undefined ? (
          <MacIconButton
            icon={Pencil}
            label="Edit message"
            tooltip="Edit"
            isDisabled={isEditDisabled}
            onPress={onEdit}
            testID="user-message-edit"
          />
        ) : null}
      </MacActionRow>
    </ReadingScaleContext.Provider>
  );
}
