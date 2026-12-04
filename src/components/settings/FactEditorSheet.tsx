// Edit Fact and Add a Fact: a small fixed sheet over the Memory page, riding just above the keyboard. No grabber; × on
// the leading edge, Save on the trailing edge, off while the field is empty.

import React from "react";
import { TextInput, View } from "react-native";
import CircleX from "lucide-react-native/icons/circle-x";
import X from "lucide-react-native/icons/x";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { Pressable } from "@/components/ui/Pressable";
import { Sheet } from "@/components/layout/Sheet";
import { SheetHeader } from "@/components/layout/SheetHeader";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, iconSize, strokeWidth } from "@/lib/design/tokens";
import { MEMORY_FACT_MAX_CHARS } from "@/modules/chat/constants";
import { SETTINGS_TITLE_MAX_FONT_SCALE } from "@/modules/settings/constants";

const F = componentLayout.factSheet;

export interface FactEditorSheetProps {
  visible: boolean;
  title: string;
  value: string;
  onChangeText: (value: string) => void;
  canSave: boolean;
  onSave: () => void;
  onClose: () => void;
}

// design: 50-settings.html#Settings · edit fact
export function FactEditorSheet({
  visible,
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
      visible={visible}
      onClose={onClose}
      snapPoints={[]}
      layout="floating"
      isScrimBlurred={false}
      contentPaddingHorizontal={F.padX}
      testID="fact-editor"
    >
      <View style={{ gap: F.gap, paddingBottom: F.padBottom }}>
        <SheetHeader
          title={title}
          isInset={false}
          titleMaxFontScale={SETTINGS_TITLE_MAX_FONT_SCALE}
          left={
            // The frame's × here is a full 44pt disc on the fill, matching the Save capsule beside it.
            <IconButton
              variant="circle"
              icon={X}
              circleSize={componentLayout.floatingHeader.orbHeight}
              size={iconSize.xl}
              tone="default"
              onPress={onClose}
              accessibilityLabel="Close"
              testID="fact-close"
            />
          }
          right={
            <Button
              size="nav"
              disabled={!canSave}
              onPress={onSave}
              maxFontSizeMultiplier={SETTINGS_TITLE_MAX_FONT_SCALE}
              testID="fact-save"
            >
              Save
            </Button>
          }
        />
        <View
          className="flex-row items-center bg-surface-raised-card"
          style={{
            minHeight: F.fieldMinHeight,
            paddingLeft: F.fieldPadLeft,
            paddingRight: F.fieldPadRight,
            borderRadius: F.fieldRadius,
            borderWidth: componentLayout.listSection.stroke,
            borderColor: colors.separator,
            gap: F.fieldGap,
          }}
        >
          <TextInput
            value={value}
            onChangeText={onChangeText}
            autoFocus
            maxLength={MEMORY_FACT_MAX_CHARS}
            selectionColor={colors.primary}
            returnKeyType="done"
            onSubmitEditing={canSave ? onSave : undefined}
            accessibilityLabel="Fact"
            className="flex-1 font-sans text-body text-foreground"
            style={{ padding: 0 }}
            testID="fact-input"
          />
          {value.length > 0 ? (
            <Pressable onPress={(): void => onChangeText("")} accessibilityLabel="Clear" hitSlop={F.clearHitSlop}>
              <CircleX size={iconSize.lg} color={colors.labelTertiary} strokeWidth={strokeWidth.bold} />
            </Pressable>
          ) : null}
        </View>
      </View>
    </Sheet>
  );
}
