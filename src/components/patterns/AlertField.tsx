// The one-line field of a typing alert (ConfirmDialog's rename flow), with its clear button.

import React, { useCallback, useRef } from "react";
import { TextInput } from "react-native";
import CircleX from "lucide-react-native/icons/circle-x";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Pressable } from "@/components/ui/Pressable";
import { componentLayout } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";

export interface AlertFieldProps {
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
  // The keyboard's Done key; absent, the key is the plain return.
  onDone?: () => void;
}

export function AlertField({ value, onChangeText, placeholder, maxLength, onDone }: AlertFieldProps): React.ReactElement {
  const colors = useThemeColors();
  const field = componentLayout.alertDialog.field;
  // A controlled value set to "" does not always reach the native field on Fabric iOS, so typing went on after the
  // old text; clear() empties the field itself.
  const inputRef = useRef<TextInput>(null);
  const clear = useCallback((): void => {
    inputRef.current?.clear();
    onChangeText("");
  }, [onChangeText]);
  return (
    <HStack
      className="bg-fill-tertiary"
      style={{
        height: field.height,
        borderRadius: field.radius,
        paddingLeft: field.padLeft,
        paddingRight: field.padRight,
        gap: field.gap,
        marginTop: field.gapAbove - componentLayout.alertDialog.blockGap,
        marginBottom: field.gapBelow,
      }}
    >
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.labelTertiary}
        {...(maxLength !== undefined ? { maxLength } : {})}
        {...(onDone !== undefined
          ? { returnKeyType: "done" as const, enablesReturnKeyAutomatically: true, onSubmitEditing: onDone }
          : {})}
        autoCapitalize="sentences"
        autoFocus
        selectTextOnFocus={false}
        cursorColor={colors.primary}
        selectionColor={colors.primary}
        className="flex-1 font-sans text-body text-foreground"
        style={{ height: field.height }}
        testID="confirm-dialog-input"
      />
      {value.length > 0 ? (
        <Pressable onPress={clear} hasHaptic={false} accessibilityLabel="Clear text" testID="confirm-dialog-input-clear">
          <Icon icon={CircleX} size="lg" color={colors.labelTertiary} />
        </Pressable>
      ) : null}
    </HStack>
  );
}
