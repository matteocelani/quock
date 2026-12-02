// Pill-shaped search field with leading magnifier + clear-X.

import React from "react";
import { TextInput, View, type TextInputProps } from "react-native";
import clsx from "clsx";
import Search from "lucide-react-native/icons/search";
import CircleX from "lucide-react-native/icons/circle-x";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, iconSize, motion, opacity, strokeWidth } from "@/lib/design/tokens";
import { Pressable } from "@/components/ui/Pressable";

export interface SearchInputProps {
  value: string;
  onChangeText: (next: string) => void;
  placeholder?: string;
  autoCapitalize?: TextInputProps["autoCapitalize"];
  autoCorrect?: boolean;
  returnKeyType?: TextInputProps["returnKeyType"];
  onSubmitEditing?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
  // Dimmed and inert, for a list with nothing to search yet.
  isDisabled?: boolean;
  autoFocus?: boolean;
  className?: string;
  testID?: string;
  clearAccessibilityLabel?: string;
}

export function SearchInput({
  value,
  onChangeText,
  placeholder,
  autoCapitalize = "none",
  autoCorrect = false,
  returnKeyType = "search",
  onSubmitEditing,
  onFocus,
  onBlur,
  isDisabled = false,
  autoFocus = false,
  className,
  testID,
  clearAccessibilityLabel = "Clear search",
}: SearchInputProps): React.ReactElement {
  const colors = useThemeColors();
  const hasValue = value.length > 0;
  // The iOS ramp's tertiary tint, which is what a placeholder is: any hand-rolled alpha reads as pre-filled text.
  const placeholderColor = colors.labelTertiary;
  const field = componentLayout.searchField;
  const handleClear = (): void => {
    onChangeText("");
  };
  return (
    <View
      // UISearchBar sits on tertiarySystemFill — the translucent wash reads on card and background alike.
      className={clsx("bg-fill-tertiary rounded-full flex-row items-center", className)}
      style={{
        height: field.height,
        paddingLeft: field.padLeft,
        paddingRight: hasValue ? field.padRight + 4 : field.padRight,
        gap: field.gap,
        ...(isDisabled ? { opacity: opacity.pressDisabled } : null),
      }}
    >
      <Search size={iconSize.lg} color={placeholderColor} strokeWidth={strokeWidth.bold} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={placeholderColor}
        autoCapitalize={autoCapitalize}
        autoCorrect={autoCorrect}
        returnKeyType={returnKeyType}
        onSubmitEditing={onSubmitEditing}
        onFocus={onFocus}
        onBlur={onBlur}
        editable={!isDisabled}
        autoFocus={autoFocus}
        // The caret takes the accent, as in the frames.
        cursorColor={colors.primary}
        selectionColor={colors.primary}
        className="flex-1 font-sans text-body text-foreground"
        testID={testID}
      />
      {hasValue ? (
        <Pressable
          onPress={handleClear}
          scale={motion.scalePressTight}
          haptic={false}
          accessibilityLabel={clearAccessibilityLabel}
          testID={testID ? `${testID}-clear` : undefined}
        >
          <CircleX size={iconSize.lg} color={placeholderColor} strokeWidth={strokeWidth.bold} />
        </Pressable>
      ) : null}
    </View>
  );
}
