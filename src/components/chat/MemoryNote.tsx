// The quiet line under a reply that saved or forgot a fact: what changed, Undo and Manage (Settings › Memory).

import React from "react";
import { View } from "react-native";
import { InlineNote } from "@/components/patterns/InlineNote";
import { Link } from "@/components/ui/Link";
import type { DbMemoryChange } from "@/lib/db/types";

const NOTE_MIN_HEIGHT = 24;
const LINK_GAP = 6;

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
    <View className="justify-center" style={{ minHeight: NOTE_MIN_HEIGHT }} testID="memory-note">
      <InlineNote
        text={memoryNoteLabel(change)}
        variant="caption1"
        gap={LINK_GAP}
        isFilling
        numberOfLines={2}
        trailing={
          <>
            {/* The links' own padding keeps the frame's spacing: 12 from the text, 18 between them. */}
            <View style={{ paddingHorizontal: LINK_GAP }}>
              <Link variant="caption1" onPress={(): void => onUndo(change)} testID="memory-undo">
                Undo
              </Link>
            </View>
            <View style={{ paddingLeft: LINK_GAP }}>
              <Link variant="caption1" onPress={onManage} accessibilityLabel="Manage memory" testID="memory-manage">
                Manage
              </Link>
            </View>
          </>
        }
      />
    </View>
  );
}

export const MemoryNote = React.memo(MemoryNoteImpl);
