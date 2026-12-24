// Edit Fact and Add a Fact: a small fixed sheet over the Memory page, riding just above the keyboard. No grabber; × on
// the leading edge, Save on the trailing edge, off while the field is empty.

import React, { useCallback } from "react";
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
  value: string;
  onChangeText: (value: string) => void;
  canSave: boolean;
  onSave: () => void;
  onClose: () => void;
}

// design: 50-settings.html#Settings · edit fact
export function FactEditorSheet({
  isOpen,
  title,
  value,
  onChangeText,
  canSave,
  onSave,
  onClose,
}: FactEditorSheetProps): React.ReactElement {
  const submit = useCallback((): void => {
    if (canSave) onSave();
  }, [canSave, onSave]);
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
              onPress={onSave}
              cap="navTitle"
              testID="fact-save"
            >
              Save
            </Button>
          }
        />
        <AlertField
          variant="card"
          value={value}
          onChangeText={onChangeText}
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
