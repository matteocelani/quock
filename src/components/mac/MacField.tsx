// A one-line field at the Mac's size: a wash, no outline, and the accent ring outside it while it has the keyboard.

import CircleX from "lucide-react-native/icons/circle-x";
import React, { useState } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { MacPressable } from "@/components/mac/MacPressable";
import { HStack } from "@/components/ui/HStack";
import { Icon, type IconProps } from "@/components/ui/Icon";
import { TextField, type TextFieldHandle } from "@/components/ui/TextField";
import { macField } from "@/lib/design/tokens/components/mac";
import { useThemeColors } from "@/lib/theme/ThemeContext";

export interface MacFieldProps {
  ref?: React.Ref<TextFieldHandle>;
  value: string;
  onChangeText: (next: string) => void;
  placeholder?: string;
  icon?: IconProps["icon"];
  // A clear button once there is text, as a search field has.
  hasClear?: boolean;
  onSubmit?: (text: string) => void;
  onFocusChange?: (isFocused: boolean) => void;
  isDisabled?: boolean;
  // Paper instead of a wash, for a field on a sheet's own gray.
  isOnSheet?: boolean;
  autoFocus?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

export function MacField({
  ref,
  value,
  onChangeText,
  placeholder,
  icon,
  hasClear = false,
  onSubmit,
  onFocusChange,
  isDisabled = false,
  isOnSheet = false,
  autoFocus = false,
  accessibilityLabel,
  testID,
  style,
}: MacFieldProps): React.ReactElement {
  const colors = useThemeColors();
  const [isFocused, setIsFocused] = useState<boolean>(false);
  const changeFocus = (next: boolean): void => {
    setIsFocused(next);
    onFocusChange?.(next);
  };
  return (
    <View style={style}>
      {isFocused ? (
        <View
          pointerEvents="none"
          className="absolute border-primary"
          style={{
            inset: -macField.ring,
            borderWidth: macField.ring,
            borderRadius: macField.ringRadius,
            opacity: macField.ringOpacity,
          }}
        />
      ) : null}
      <HStack
        className={isOnSheet ? "bg-mac-composer" : "bg-fill-tertiary"}
        style={{
          height: macField.height,
          paddingHorizontal: macField.padX,
          borderRadius: macField.radius,
          gap: macField.gap,
        }}
      >
        {icon !== undefined ? <Icon icon={icon} size={macField.glyph} stroke="heavy" color={colors.labelSecondary} /> : null}
        <View className="flex-1">
          <TextField
            {...(ref !== undefined ? { ref } : {})}
            value={value}
            onChangeText={onChangeText}
            {...(placeholder !== undefined ? { placeholder } : {})}
            // Beside a glyph the word names the field, and wears the glyph's ink.
            {...(icon !== undefined ? { placeholderColor: colors.labelSecondary } : {})}
            {...(onSubmit !== undefined ? { onSubmit } : {})}
            autoCapitalize="none"
            autoFocus={autoFocus}
            isDisabled={isDisabled}
            hasSurface={false}
            onFocus={(): void => changeFocus(true)}
            onBlur={(): void => changeFocus(false)}
            {...(accessibilityLabel !== undefined ? { accessibilityLabel } : {})}
            {...(testID !== undefined ? { testID } : {})}
          />
        </View>
        {hasClear && value.length > 0 ? (
          <MacPressable onPress={(): void => onChangeText("")} accessibilityLabel="Clear search">
            <Icon icon={CircleX} size={macField.glyph} color={colors.labelSecondary} />
          </MacPressable>
        ) : null}
      </HStack>
    </View>
  );
}
