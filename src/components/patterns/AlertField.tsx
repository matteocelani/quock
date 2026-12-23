// The one-line field with its clear button: a typing alert's (ConfirmDialog's rename flow) on the tertiary fill, or the
// fact editor's on the raised card.

import React, { useCallback, useRef } from "react";
import CircleX from "lucide-react-native/icons/circle-x";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Pressable } from "@/components/ui/Pressable";
import { TextField, type TextFieldHandle } from "@/components/ui/TextField";
import { componentLayout } from "@/lib/design/tokens";
import { iconSize, size } from "@/lib/design/tokens/foundation";
import { useThemeColors } from "@/lib/theme/ThemeContext";

// The lg clear glyph pads out to the one hit-target floor.
const CLEAR_HIT_SLOP = (size.hitTargetMin - iconSize.lg) / 2;

export interface AlertFieldProps {
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
  // The keyboard's Done key; absent, the key is the plain return.
  onDone?: () => void;
  // fill sits inside an alert; card is a raised card with a hairline, on a sheet's raised page.
  variant?: "fill" | "card";
  accessibilityLabel?: string;
  testID?: string;
}

export function AlertField({
  value,
  onChangeText,
  placeholder,
  maxLength,
  onDone,
  variant = "fill",
  accessibilityLabel,
  testID = "confirm-dialog-input",
}: AlertFieldProps): React.ReactElement {
  const colors = useThemeColors();
  const field = componentLayout.alertDialog.field;
  const card = componentLayout.factSheet;
  const isCard = variant === "card";
  // A controlled value set to "" does not always reach the native field on Fabric iOS, so typing went on after the
  // old text; clear() empties the field itself.
  const inputRef = useRef<TextFieldHandle>(null);
  const clear = useCallback((): void => {
    inputRef.current?.clear();
    onChangeText("");
  }, [onChangeText]);
  return (
    <HStack
      gap={isCard ? card.fieldGap : undefined}
      className={isCard ? "bg-surface-raised-card" : "bg-fill-tertiary"}
      style={
        isCard
          ? {
              minHeight: card.fieldMinHeight,
              paddingLeft: card.fieldPadLeft,
              paddingRight: card.fieldPadRight,
              borderRadius: card.fieldRadius,
              borderWidth: componentLayout.listSection.stroke,
              borderColor: colors.separator,
            }
          : {
              height: field.height,
              borderRadius: field.radius,
              paddingLeft: field.padLeft,
              paddingRight: field.padRight,
              gap: field.gap,
              marginTop: field.gapAbove - componentLayout.alertDialog.blockGap,
              marginBottom: field.gapBelow,
            }
      }
    >
      <TextField
        ref={inputRef}
        hasSurface={false}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        maxLength={maxLength}
        onSubmit={onDone}
        autoCapitalize="sentences"
        autoFocus
        className="flex-1"
        inputStyle={isCard ? { padding: 0, height: size.hitTargetMin } : { height: field.height }}
        accessibilityLabel={accessibilityLabel}
        testID={testID}
      />
      {value.length > 0 ? (
        <Pressable
          onPress={clear}
          hasHaptic={false}
          hitSlop={CLEAR_HIT_SLOP}
          accessibilityLabel="Clear text"
          testID={`${testID}-clear`}
        >
          <Icon icon={CircleX} size="lg" color={colors.labelTertiary} />
        </Pressable>
      ) : null}
    </HStack>
  );
}
