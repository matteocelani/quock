// Edit Fact and Add a Fact: a small fixed sheet over the Memory page, riding just above the keyboard. No grabber; × on
// the leading edge, Save on the trailing edge, off while the field is empty.

import React, { useCallback, useState } from "react";
import X from "lucide-react-native/icons/x";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { Stack } from "@/components/ui/Stack";
import { AlertField } from "@/components/patterns/AlertField";
import { Sheet } from "@/components/layout/Sheet";
import { SheetHeader } from "@/components/layout/SheetHeader";
import { componentLayout } from "@/lib/design/tokens";
import { MEMORY_FACT_MAX_CHARS } from "@/lib/constants/magic-numbers";

const F = componentLayout.factSheet;

export interface FactEditorSheetProps {
  isOpen: boolean;
  title: string;
  // What the field holds as the sheet opens.
  initialText: string;
  onSave: (text: string) => void;
  onClose: () => void;
}

// design: 50-settings.html#Settings · edit fact
export function FactEditorSheet({
  isOpen,
  title,
  initialText,
  onSave,
  onClose,
}: FactEditorSheetProps): React.ReactElement {
  // The draft lives beside its field: the Settings card draws this sheet a commit late, and a late value undoes a key.
  const [draft, setDraft] = useState<string>(initialText);
  const [isOpenSeen, setIsOpenSeen] = useState<boolean>(isOpen);
  if (isOpen !== isOpenSeen) {
    setIsOpenSeen(isOpen);
    if (isOpen) setDraft(initialText);
  }
  const canSave = draft.trim().length > 0;
  const submit = useCallback((): void => {
    if (canSave) onSave(draft);
  }, [canSave, draft, onSave]);
  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      snapPoints={[]}
      layout="floating"
      isScrimBlurred={false}
      contentPaddingHorizontal={F.padX}
      testID="fact-editor"
    >
      <Stack gap={F.gap} style={{ paddingBottom: F.padBottom }}>
        <SheetHeader
          title={title}
          isInset={false}
          titleCap="navTitle"
          left={
            // The frame's × here is a full 44pt disc on the fill, matching the Save capsule beside it.
            <IconButton
              variant="circle"
              icon={X}
              size="lg"
              iconSize="xl"
              tone="default"
              onPress={onClose}
              accessibilityLabel="Close"
              testID="fact-close"
            />
          }
          right={
            <Button
              size="md"
              isDisabled={!canSave}
              onPress={submit}
              cap="navTitle"
              testID="fact-save"
            >
              Save
            </Button>
          }
        />
        <AlertField
          variant="card"
          value={draft}
          onChangeText={setDraft}
          placeholder="Something Quock should remember"
          maxLength={MEMORY_FACT_MAX_CHARS}
          onDone={submit}
          accessibilityLabel="Fact"
          testID="fact-input"
        />
      </Stack>
    </Sheet>
  );
}
