// The quiet line under a reply that saved or forgot a fact: what changed, Undo and Manage (Settings › Memory).

import React from "react";
import { View } from "react-native";
import { InlineNote } from "@/components/patterns/InlineNote";
import { MacMemoryNote } from "@/components/mac/thread/MacMemoryNote";
import { Link } from "@/components/ui/Link";
import { componentLayout } from "@/lib/design/tokens";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import type { DbMemoryChange } from "@/lib/db/types";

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
  if (IS_MAC_BUILD) return <MacMemoryNote text={memoryNoteLabel(change)} onUndo={(): void => onUndo(change)} onManage={onManage} />;
  return (
    <View className="justify-center" style={{ minHeight: componentLayout.memoryNote.minHeight }} testID="memory-note">
      <InlineNote
        text={memoryNoteLabel(change)}
        variant="caption1"
        gap={componentLayout.memoryNote.linkGap}
        isFilling
        numberOfLines={2}
        trailing={
          <>
            {/* The links' own padding keeps the frame's spacing (12 from the text, 18 between them) and is touchable. */}
            <Link variant="caption1" onPress={(): void => onUndo(change)} style={{ paddingHorizontal: componentLayout.memoryNote.linkGap }} testID="memory-undo">
              Undo
            </Link>
            <Link
              variant="caption1"
              onPress={onManage}
              style={{ paddingLeft: componentLayout.memoryNote.linkGap }}
              accessibilityLabel="Manage memory"
              testID="memory-manage"
            >
              Manage
            </Link>
          </>
        }
      />
    </View>
  );
}

export const MemoryNote = React.memo(MemoryNoteImpl);
