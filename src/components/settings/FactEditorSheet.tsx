// Edit Fact and Add a Fact: a small fixed card over the Memory page, riding just above the keyboard. No grabber; × on the
// leading edge, Save on the trailing edge, off while the field is empty.

import React, { useEffect, useRef } from "react";
import { Pressable as RNPressable, Text, TextInput, View } from "react-native";
import { useKeyboardState } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import CircleX from "lucide-react-native/icons/circle-x";
import X from "lucide-react-native/icons/x";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { Pressable } from "@/components/ui/Pressable";
import { useTheme, useThemeColors } from "@/lib/theme/ThemeContext";
import { boxShadow, componentLayout, iconSize, sheetPrimitive, zLayer } from "@/lib/design/tokens";
import { MEMORY_FACT_MAX_CHARS } from "@/modules/chat/constants";
import { FACT_FIELD_MIN_HEIGHT, FACT_SHEET_KEYBOARD_GAP } from "@/modules/settings/constants";

const CARD_RADIUS = sheetPrimitive.cornerRadiusTop;
const FIELD_RADIUS = 16;

export interface FactEditorSheetProps {
  visible: boolean;
  title: string;
  value: string;
  onChangeText: (value: string) => void;
  canSave: boolean;
  onSave: () => void;
  onClose: () => void;
}

export function FactEditorSheet({
  visible,
  title,
  value,
  onChangeText,
  canSave,
  onSave,
  onClose,
}: FactEditorSheetProps): React.ReactElement | null {
  const colors = useThemeColors();
  const { resolved } = useTheme();
  const insets = useSafeAreaInsets();
  const keyboardHeight = useKeyboardState((s) => s.height);
  const inputRef = useRef<TextInput>(null);
  useEffect(() => {
    if (visible) inputRef.current?.focus();
  }, [visible]);
  if (!visible) return null;
  const bottom = Math.max(keyboardHeight, insets.bottom) + FACT_SHEET_KEYBOARD_GAP;
  return (
    <View className="absolute inset-0" style={{ zIndex: zLayer.dialog }} testID="fact-editor">
      <RNPressable
        className="absolute inset-0"
        style={{ backgroundColor: colors.scrimSheet }}
        onPress={onClose}
        accessibilityLabel="Close"
      />
      <View
        className="absolute bg-surface-raised"
        style={{
          left: sheetPrimitive.insetMargin,
          right: sheetPrimitive.insetMargin,
          bottom,
          borderRadius: CARD_RADIUS,
          padding: 14,
          paddingBottom: 16,
          gap: 14,
          boxShadow: boxShadow.sheet[resolved],
        }}
        accessibilityViewIsModal
      >
        <View className="flex-row items-center justify-between" style={{ minHeight: componentLayout.floatingHeader.orbHeight }}>
          {/* The frame's × here is a full 44pt solid disc in the label colour, matching the Save capsule beside it. */}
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
          <Text
            className="absolute font-sans font-semibold text-headline text-foreground text-center"
            style={{ left: 90, right: 90 }}
            numberOfLines={1}
          >
            {title}
          </Text>
          <Button size="nav" disabled={!canSave} onPress={onSave} testID="fact-save">
            Save
          </Button>
        </View>
        <View
          className="flex-row items-center bg-surface-raised-card"
          style={{
            minHeight: FACT_FIELD_MIN_HEIGHT,
            paddingLeft: 16,
            paddingRight: 12,
            borderRadius: FIELD_RADIUS,
            borderWidth: componentLayout.listSection.stroke,
            borderColor: colors.separator,
            gap: 8,
          }}
        >
          <TextInput
            ref={inputRef}
            value={value}
            onChangeText={onChangeText}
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
            <Pressable onPress={(): void => onChangeText("")} accessibilityLabel="Clear" hitSlop={10}>
              <CircleX size={18} color={colors.labelTertiary} strokeWidth={2} />
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}
