// Edit Fact and Add a Fact: a small fixed sheet over the Memory page, riding just above the keyboard. No grabber; × on
// the leading edge, Save on the trailing edge, off while the field is empty.

import React from "react";
import { TextInput } from "react-native";
import CircleX from "lucide-react-native/icons/circle-x";
import X from "lucide-react-native/icons/x";
import { Button } from "@/components/ui/Button";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { IconButton } from "@/components/ui/IconButton";
import { Pressable } from "@/components/ui/Pressable";
import { Stack } from "@/components/ui/Stack";
import { Sheet } from "@/components/layout/Sheet";
import { SheetHeader } from "@/components/layout/SheetHeader";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout } from "@/lib/design/tokens";
import { iconSize, size } from "@/lib/design/tokens/foundation";
import { MEMORY_FACT_MAX_CHARS } from "@/lib/constants/magic-numbers";

const F = componentLayout.factSheet;
// The lg clear glyph pads out to the one hit-target floor.
const CLEAR_HIT_SLOP = (size.hitTargetMin - iconSize.lg) / 2;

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
  const colors = useThemeColors();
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
        <HStack
          gap={F.fieldGap}
          className="bg-surface-raised-card"
          style={{
            minHeight: F.fieldMinHeight,
            paddingLeft: F.fieldPadLeft,
            paddingRight: F.fieldPadRight,
            borderRadius: F.fieldRadius,
            borderWidth: componentLayout.listSection.stroke,
            borderColor: colors.separator,
          }}
        >
          <TextInput
            value={value}
            onChangeText={onChangeText}
            autoFocus
            maxLength={MEMORY_FACT_MAX_CHARS}
            selectionColor={colors.primary}
            placeholderTextColor={colors.labelTertiary}
            placeholder="Something Quock should remember"
            returnKeyType="done"
            onSubmitEditing={canSave ? onSave : undefined}
            accessibilityLabel="Fact"
            className="flex-1 font-sans text-body text-foreground"
            style={{ padding: 0, height: size.hitTargetMin }}
            testID="fact-input"
          />
          {value.length > 0 ? (
            <Pressable onPress={(): void => onChangeText("")} accessibilityLabel="Clear" hitSlop={CLEAR_HIT_SLOP}>
              <Icon icon={CircleX} size="lg" color={colors.labelTertiary} />
            </Pressable>
          ) : null}
        </HStack>
      </Stack>
    </Sheet>
  );
}
