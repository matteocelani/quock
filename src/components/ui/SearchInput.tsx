// The design's search field (.q-search): a fill-tertiary pill, magnifier, placeholder in tertiary, a clear × once typed.

import React, { useEffect, useRef } from "react";
import { TextInput, View, type TextInputProps } from "react-native";
import clsx from "clsx";
import Search from "lucide-react-native/icons/search";
import CircleX from "lucide-react-native/icons/circle-x";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, motion, strokeWidth } from "@/lib/design/tokens";
import { textScaleCap } from "@/lib/design/tokens/foundation";
import { Pressable } from "@/components/ui/Pressable";
import { useIsLargeText } from "@/lib/hooks/useIsLargeText";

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
  // Bumped to focus the field from outside, as ⌘F does for the chats search.
  focusSignal?: number;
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
  focusSignal = 0,
  className,
  testID,
  clearAccessibilityLabel = "Clear search",
}: SearchInputProps): React.ReactElement {
  const colors = useThemeColors();
  const inputRef = useRef<TextInput>(null);
  useEffect(() => {
    if (focusSignal > 0) inputRef.current?.focus();
  }, [focusSignal]);
  const hasValue = value.length > 0;
  // The iOS ramp's tertiary tint, which is what a placeholder is: any hand-rolled alpha reads as pre-filled text.
  const placeholderColor = colors.labelTertiary;
  const field = componentLayout.searchField;
  const isLargeText = useIsLargeText();
  const icon = isLargeText ? field.ax.icon : field.icon;
  const handleClear = (): void => {
    onChangeText("");
  };
  return (
    <View
      // UISearchBar sits on tertiarySystemFill — the translucent wash reads on card and background alike.
      className={clsx("bg-fill-tertiary rounded-full flex-row items-center", className)}
      style={{
        height: isLargeText ? field.ax.height : field.height,
        paddingLeft: isLargeText ? field.ax.padX : field.padLeft,
        paddingRight: isLargeText ? field.ax.padX : hasValue ? field.padRightClear : field.padRight,
        gap: isLargeText ? field.ax.gap : field.gap,
        ...(isDisabled ? { opacity: field.disabledOpacity } : null),
      }}
    >
      <Search size={icon} color={placeholderColor} strokeWidth={strokeWidth.bold} />
      <TextInput
        ref={inputRef}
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
        // The field keeps its 56pt height past AX3, so the text stops growing at AX3's 31pt.
        maxFontSizeMultiplier={textScaleCap.searchField}
        className="flex-1 font-sans text-body text-foreground"
        style={{ paddingVertical: 0 }}
        testID={testID}
      />
      {hasValue ? (
        <Pressable
          onPress={handleClear}
          scale={motion.scalePressTight}
          hasHaptic={false}
          accessibilityLabel={clearAccessibilityLabel}
          testID={testID ? `${testID}-clear` : undefined}
        >
          <CircleX size={icon} color={placeholderColor} strokeWidth={strokeWidth.bold} />
        </Pressable>
      ) : null}
    </View>
  );
}
