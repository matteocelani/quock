// Single- or multi-line input. Multi-line grows to `maxLines`, then RN's internal scroll kicks in.

import clsx from "clsx";
import React, { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import {
  StyleSheet,
  TextInput,
  type StyleProp,
  type TextStyle,
  type TextInputProps,
  type TextInputSubmitEditingEvent,
  type ViewStyle,
} from "react-native";
import { GestureDetector, type NativeGesture } from "react-native-gesture-handler";
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { springEasing } from "@/lib/design/motion";
import { componentLayout, size, timingsNamed } from "@/lib/design/tokens";

// Horizontal padding inside the single-line input box, matching the px-3 class on the multi-line baseClass so both modes feel identical.
const SINGLE_LINE_PADDING_X = 12;

export interface TextFieldHandle {
  // A controlled value set to "" does not always reach the native field on Fabric iOS; clear() empties the field itself.
  clear: () => void;
  focus: () => void;
}

export interface TextFieldProps {
  ref?: React.Ref<TextFieldHandle>;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  /** Defaults to the tertiary label. */
  placeholderColor?: string;
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
  autoComplete?: TextInputProps["autoComplete"];
  keyboardType?: TextInputProps["keyboardType"];
  isMultiline?: boolean;
  maxLength?: number;
  /** Max number of lines the multi-line field grows to. Default 8. */
  maxLines?: number;
  /** Override the multi-line row height when the caller's typography differs from the default (22 = IBM Plex Sans 16pt). */
  lineHeight?: number;
  /** Multi-line vertical padding inside the field; the composer card owns its own padding and passes 0. */
  paddingY?: number;
  isDisabled?: boolean;
  onFocus?: () => void;
  onBlur?: () => void;
  onSelectionChange?: TextInputProps["onSelectionChange"];
  /** Multi-line only: ties the native text view to a caller's gesture, so both can run on one touch. */
  gesture?: NativeGesture | undefined;
  className?: string;
  /** Override the multi-line wrapper's classes (rounded-lg surface, border, padding). */
  containerClassName?: string;
  /** Extra style on the field wrapper — for exact-pt geometry from tokens. */
  containerStyle?: StyleProp<ViewStyle>;
  /** Style passed through to the underlying TextInput; lets callers tune typography. */
  inputStyle?: StyleProp<TextStyle>;
  testID?: string;
  accessibilityLabel?: string;
  /** Each increase focuses the multi-line input, e.g. when an edit drops its text into the composer. */
  focusSignal?: number;
  /** Return sends instead of adding a line, as a chat composer does; on one line the key reads Done. */
  // Hands over what the field holds: Return can come before React has drawn the last letter.
  onSubmit?: (text: string) => void;
  autoFocus?: boolean;
  /** Single-line only: the text comes selected, for a field that renames what it holds. */
  shouldSelectOnFocus?: boolean;
  /** Single-line only: false drops the capsule, its focus ring and padding, for a caller that draws the surface. */
  hasSurface?: boolean;
}

export function TextField({
  ref,
  value,
  onChangeText,
  placeholder,
  placeholderColor,
  autoCapitalize,
  autoComplete,
  keyboardType,
  isMultiline = false,
  maxLength,
  maxLines = 8,
  // 22 = IBM Plex Sans 16pt rendered line-height; callers (e.g. Composer) override.
  lineHeight = componentLayout.composer.inputLineHeight,
  paddingY = componentLayout.composer.inputPaddingY,
  isDisabled = false,
  onFocus,
  onBlur,
  onSelectionChange,
  gesture,
  className,
  containerClassName,
  containerStyle,
  inputStyle,
  testID,
  accessibilityLabel,
  focusSignal = 0,
  onSubmit,
  autoFocus,
  shouldSelectOnFocus = false,
  hasSurface = true,
}: TextFieldProps): React.ReactElement {
  const colors = useThemeColors();
  const isEditable = !isDisabled;
  const inputRef = useRef<TextInput>(null);
  useImperativeHandle(
    ref,
    () => ({
      clear: (): void => inputRef.current?.clear(),
      focus: (): void => inputRef.current?.focus(),
    }),
    [],
  );
  useEffect(() => {
    if (focusSignal > 0) inputRef.current?.focus();
  }, [focusSignal]);
  const [isFocused, setIsFocused] = useState<boolean>(false);
  // 0..1 drives the hairline→primary border crossfade on focus.
  const focusProgress = useSharedValue(0);
  useEffect(() => {
    focusProgress.value = withTiming(isFocused ? 1 : 0, {
      duration: timingsNamed.focus,
      easing: springEasing,
    });
  }, [isFocused, focusProgress]);
  // React Native measures words already in the field with the type they had before a change of size. This one follows a
  // layout later and has the field measured again; without it the old height stays until the next key.
  const [settledLineHeight, setSettledLineHeight] = useState<number>(lineHeight);
  useLayoutEffect(() => setSettledLineHeight(lineHeight), [lineHeight]);
  const handleFocus = (): void => {
    setIsFocused(true);
    onFocus?.();
  };
  const handleBlur = (): void => {
    setIsFocused(false);
    onBlur?.();
  };
  const handleSubmit = (event: TextInputSubmitEditingEvent): void => onSubmit?.(event.nativeEvent.text);
  const animatedBorderStyle = useAnimatedStyle(() => ({
    borderColor: interpolateColor(
      focusProgress.value,
      [0, 1],
      [colors.border, colors.primary],
    ),
  }));
  // Border lives on the wrapper so Reanimated can animate its color without doubling the inner input's own line.
  const baseClass =
    "bg-card rounded-lg text-foreground font-sans text-body px-3";
  if (!isMultiline) {
    const singleLineInput = (
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={placeholderColor ?? colors.labelTertiary}
        {...(maxLength !== undefined ? { maxLength } : {})}
        autoCapitalize={autoCapitalize}
        autoComplete={autoComplete}
        keyboardType={keyboardType}
        autoFocus={autoFocus}
        editable={isEditable}
        onFocus={handleFocus}
        onBlur={handleBlur}
        multiline={false}
        {...(shouldSelectOnFocus ? { selectTextOnFocus: true } : {})}
        numberOfLines={1}
        // Belt-and-braces against any internal RN path that might toggle the text view to lay out as a multi-line measurer.
        scrollEnabled
        cursorColor={colors.primary}
        selectionColor={colors.primary}
        {...(onSubmit !== undefined
          ? { returnKeyType: "done" as const, enablesReturnKeyAutomatically: true, onSubmitEditing: handleSubmit }
          : {})}
        testID={testID}
        accessibilityLabel={accessibilityLabel}
        className={clsx(
          "text-foreground font-sans text-body",
          hasSurface && "px-3",
          className,
        )}
        style={
          hasSurface
            ? [
                {
                  flex: 1,
                  width: "100%",
                  paddingHorizontal: SINGLE_LINE_PADDING_X,
                },
                inputStyle,
              ]
            : inputStyle
        }
      />
    );
    if (!hasSurface) return singleLineInput;
    return (
      // iOS 27 grouped text field: capsule on the translucent system fill; the hairline rest-border is near-invisible on the wash and the focus crossfade paints the primary ring.
      <Animated.View
        className="bg-fill-secondary rounded-full"
        // `alignSelf: 'stretch'` forces span on Fabric iOS 26 — width:100% loses to intrinsic content width.
        style={[
          {
            borderWidth: StyleSheet.hairlineWidth,
            width: "100%",
            alignSelf: "stretch",
            height: size.hitTargetMin,
            overflow: "hidden",
          },
          animatedBorderStyle,
          containerStyle,
        ]}
      >
        {singleLineInput}
      </Animated.View>
    );
  }

  // No explicit `height` — RN auto-sizes the multiline TextInput between minHeight and maxHeight; past maxHeight it scrolls internally. Manual contentSize tracking jittered on iOS Fabric, so the platform owns the layout.
  const oneLineHeight = lineHeight + paddingY * 2;
  const minHeight = settledLineHeight + paddingY * 2;
  const maxHeight = maxLines * lineHeight + paddingY * 2;
  // Pin to one line while empty: iOS Fabric keeps a stale multi-line contentSize for a frame after a programmatic
  // clear (e.g. on send), flashing the box to two lines. Deriving from value (not contentSize) avoids the jitter.
  const isEmpty = value.length === 0;
  // When the caller owns the container surface the inner TextInput drops its own padding/border to avoid doubling.
  const hasCustomContainer = containerClassName !== undefined;
  const wrapperClass = hasCustomContainer
    ? clsx(containerClassName, "overflow-hidden")
    : "bg-card rounded-lg justify-center overflow-hidden";
  // A caller-supplied className owns the type tier; the iOS Body tier backfills when none is given.
  const innerClass = hasCustomContainer
    ? clsx("text-foreground font-sans", className ?? "text-body")
    : clsx(baseClass, className);
  const input = (
    <TextInput
      ref={inputRef}
      value={value}
      onChangeText={onChangeText}
      {...(maxLength !== undefined ? { maxLength } : {})}
      placeholder={placeholder}
      autoCapitalize={autoCapitalize}
      autoComplete={autoComplete}
      keyboardType={keyboardType}
      autoFocus={autoFocus}
      editable={isEditable}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onSelectionChange={onSelectionChange}
      multiline
      placeholderTextColor={placeholderColor ?? colors.labelTertiary}
      // The caret and the selection wear the accent, as the design draws them.
      selectionColor={colors.primary}
      {...(onSubmit !== undefined ? { submitBehavior: "submit" as const, onSubmitEditing: handleSubmit } : {})}
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      style={[
        {
          paddingTop: paddingY,
          paddingBottom: paddingY,
          textAlignVertical: "top",
          minHeight,
          maxHeight,
          ...(isEmpty ? { height: oneLineHeight } : null),
        },
        inputStyle,
      ]}
      className={innerClass}
    />
  );
  return (
    <Animated.View
      className={wrapperClass}
      // `overflow-hidden` is not cosmetic here: without it the rounded container does not clip the TextInput, so the
      // native scroll indicator and the end glyphs of a wrapped line paint outside the corner curve.
      style={
        hasCustomContainer
          ? containerStyle
          : [
              { borderWidth: StyleSheet.hairlineWidth },
              animatedBorderStyle,
              containerStyle,
            ]
      }
    >
      {gesture === undefined ? input : <GestureDetector gesture={gesture}>{input}</GestureDetector>}
    </Animated.View>
  );
}
