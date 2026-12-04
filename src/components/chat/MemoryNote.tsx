// The quiet line under a reply that saved or forgot a fact: what changed, Undo and Manage (Settings › Memory).

import React from "react";
import { Text, View } from "react-native";
import { Pressable } from "@/components/ui/Pressable";
import type { DbMemoryChange } from "@/lib/db/types";

const NOTE_MIN_HEIGHT = 24;
const LINK_GAP = 6;
// The 24pt line lifted to the 44pt minimum target, so Undo and Manage stay quiet links yet easy to hit.
const LINK_HIT_SLOP = { top: 10, bottom: 10, left: 4, right: 4 } as const;

export interface MemoryNoteProps {
  change: DbMemoryChange;
  onUndo: (change: DbMemoryChange) => void;
  onManage: () => void;
}

export function memoryNoteLabel(change: DbMemoryChange): string {
  return change.kind === "saved"
    ? `Saved to memory · ${change.content}`
    : `Forgot · ${change.content}`;
}

// design: 20-conversation.html#Conversation · memory
function MemoryNoteImpl({
  change,
  onUndo,
  onManage,
}: MemoryNoteProps): React.ReactElement {
  return (
    <View
      className="flex-row items-center"
      style={{ gap: LINK_GAP, minHeight: NOTE_MIN_HEIGHT }}
      testID="memory-note"
    >
      <Text
        className="flex-1 font-sans text-caption-1 text-label-secondary"
        numberOfLines={2}
      >
        {memoryNoteLabel(change)}
      </Text>
      <Pressable
        onPress={(): void => onUndo(change)}
        scale={1}
        accessibilityLabel="Undo"
        hitSlop={LINK_HIT_SLOP}
        testID="memory-undo"
      >
        <View style={{ paddingHorizontal: LINK_GAP }}>
          <Text className="font-sans text-caption-1 font-semibold text-primary">
            Undo
          </Text>
        </View>
      </Pressable>
      <Pressable
        onPress={onManage}
        scale={1}
        accessibilityLabel="Manage memory"
        hitSlop={LINK_HIT_SLOP}
        testID="memory-manage"
      >
        <View style={{ paddingLeft: LINK_GAP }}>
          <Text className="font-sans text-caption-1 font-semibold text-primary">
            Manage
          </Text>
        </View>
      </Pressable>
    </View>
  );
}

export const MemoryNote = React.memo(MemoryNoteImpl);
