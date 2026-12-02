// The quiet line under a reply that saved or forgot a fact: what changed, Undo and Manage (Settings › Memory).

import React from "react";
import { Text, View } from "react-native";
import { Pressable } from "@/components/ui/Pressable";
import type { DbMemoryChange } from "@/lib/db/types";

const NOTE_MIN_HEIGHT = 24;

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

function MemoryNoteImpl({
  change,
  onUndo,
  onManage,
}: MemoryNoteProps): React.ReactElement {
  return (
    <View
      className="flex-row items-center"
      style={{ gap: 6, minHeight: NOTE_MIN_HEIGHT }}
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
        testID="memory-undo"
      >
        <View style={{ paddingHorizontal: 6 }}>
          <Text className="font-sans text-caption-1 font-semibold text-primary">
            Undo
          </Text>
        </View>
      </Pressable>
      <Pressable
        onPress={onManage}
        scale={1}
        accessibilityLabel="Manage memory"
        testID="memory-manage"
      >
        <View style={{ paddingLeft: 6 }}>
          <Text className="font-sans text-caption-1 font-semibold text-primary">
            Manage
          </Text>
        </View>
      </Pressable>
    </View>
  );
}

export const MemoryNote = React.memo(MemoryNoteImpl);
