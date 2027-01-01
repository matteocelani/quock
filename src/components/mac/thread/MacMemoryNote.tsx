import React from "react";
import { View } from "react-native";
import Brain from "lucide-react-native/icons/brain";
import { MacPressable } from "@/components/mac/MacPressable";
import { MacMeta } from "@/components/mac/thread/MacMeta";
import { Icon } from "@/components/ui/Icon";
import { Text } from "@/components/ui/Text";
import { macThread } from "@/lib/design/tokens/components/macThread";

export interface MacMemoryNoteProps {
  text: string;
  onUndo: () => void;
  onManage: () => void;
}

interface NoteLinkProps {
  label: string;
  hint?: string;
  onPress: () => void;
  testID: string;
}

function NoteLink({ label, hint = label, onPress, testID }: NoteLinkProps): React.ReactElement {
  return (
    <View style={{ marginLeft: macThread.noteLinkBefore }}>
      <MacPressable onPress={onPress} accessibilityLabel={hint} testID={testID}>
        <Text variant="callout" tone="accent">
          {label}
        </Text>
      </MacPressable>
    </View>
  );
}

// design: 20-conversation.mac.html#Mac · Conversation · versions and branch
export function MacMemoryNote({ text, onUndo, onManage }: MacMemoryNoteProps): React.ReactElement {
  return (
    <MacMeta
      leading={<Icon icon={Brain} size={macThread.glyph} tone="muted" />}
      text={text}
      isWrapping
      trailing={
        <>
          <NoteLink label="Undo" onPress={onUndo} testID="memory-undo" />
          <NoteLink label="Manage" hint="Manage memory" onPress={onManage} testID="memory-manage" />
        </>
      }
      testID="memory-note"
    />
  );
}
