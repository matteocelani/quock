// One remembered fact: text to select, or the field that rewrites it in place.

import clsx from "clsx";
import React, { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { MacPressable } from "@/components/mac/MacPressable";
import { FocusRing } from "@/components/mac/settings/FocusRing";
import { Text } from "@/components/ui/Text";
import { TextField, type TextFieldHandle } from "@/components/ui/TextField";
import { DOUBLE_CLICK_MS, MEMORY_FACT_MAX_CHARS } from "@/lib/constants/magic-numbers";
import { macSettings } from "@/lib/design/tokens/components/macSettings";
import { MacControl } from "@/lib/mac/MacControl";
import { MacKeys, type MacKey } from "@/lib/mac/MacKeys";
import { useThemeColors } from "@/lib/theme/ThemeContext";

const { edit, list } = macSettings;
const EDIT_KEYS: readonly MacKey[] = ["escape"];

export interface FactRowProps {
  text: string;
  isAlternate: boolean;
  isSelected: boolean;
  // The list has the keyboard, so its selection wears the accent.
  isListFocused: boolean;
  onPress: () => void;
  onEdit: () => void;
}

export function FactRow({
  text,
  isAlternate,
  isSelected,
  isListFocused,
  onPress,
  onEdit,
}: FactRowProps): React.ReactElement {
  const colors = useThemeColors();
  const pressedAt = useRef<number>(0);
  const isAccented = isSelected && isListFocused;
  const press = (): void => {
    const now = Date.now();
    const isDouble = now - pressedAt.current < DOUBLE_CLICK_MS;
    pressedAt.current = isDouble ? 0 : now;
    if (isDouble) onEdit();
    else onPress();
  };
  return (
    <MacControl tooltip={text}>
      <MacPressable
        onPress={press}
        accessibilityRole="button"
        accessibilityLabel={text}
        accessibilityState={{ selected: isSelected }}
      >
        <View
          className={clsx(
            "justify-center",
            isAccented ? "bg-primary" : isSelected ? "bg-mac-selection" : isAlternate && "bg-mac-row-alt",
          )}
          style={{ height: list.rowHeight, paddingHorizontal: list.rowPadX, borderRadius: list.rowRadius }}
        >
          <Text numberOfLines={1} {...(isAccented ? { style: { color: colors.primaryForeground } } : {})}>
            {text}
          </Text>
        </View>
      </MacPressable>
    </MacControl>
  );
}

export interface FactFieldProps {
  initialText: string;
  label: string;
  // Resolves false when the fact was refused, and a toast says why.
  onSave: (text: string) => Promise<boolean>;
  onClose: (isByKey: boolean) => void;
}

export function FactField({ initialText, label, onSave, onClose }: FactFieldProps): React.ReactElement {
  const [text, setText] = useState<string>(initialText);
  const [isFocused, setIsFocused] = useState<boolean>(false);
  const field = useRef<TextFieldHandle>(null);
  // Return saves and then takes the focus away, which would save a second time.
  const isLeaving = useRef<boolean>(false);
  const leave = (isByKey: boolean): void => {
    isLeaving.current = true;
    onClose(isByKey);
  };
  // Return brings the field's own text: on a fast one the last letter is not in the state yet.
  const save = (isByKey: boolean, typed: string = text): void => {
    if (isLeaving.current) return;
    if (typed.trim() === "" || typed === initialText) {
      leave(isByKey);
      return;
    }
    isLeaving.current = true;
    void onSave(typed).then((isSaved) => {
      if (isSaved || !isByKey) {
        onClose(isByKey);
        return;
      }
      isLeaving.current = false;
      field.current?.focus();
    });
  };
  // Another pane, or the + under the list, takes the field away with no blur.
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  useEffect(() => () => saveRef.current(false), []);
  return (
    <View className="justify-center" style={{ height: list.rowHeight, paddingHorizontal: edit.inset }}>
      <MacKeys keys={EDIT_KEYS} onKey={(): void => leave(true)}>
        {isFocused ? <FocusRing radius={edit.ringRadius} /> : null}
        <View
          className="justify-center bg-mac-composer"
          style={{ height: edit.height, paddingHorizontal: edit.padX, borderRadius: edit.radius }}
        >
          <TextField
            ref={field}
            value={text}
            onChangeText={setText}
            onSubmit={(typed): void => save(true, typed)}
            onFocus={(): void => setIsFocused(true)}
            onBlur={(): void => {
              setIsFocused(false);
              save(false);
            }}
            maxLength={MEMORY_FACT_MAX_CHARS}
            autoFocus
            hasSurface={false}
            accessibilityLabel={label}
            testID="settings-fact-field"
          />
        </View>
      </MacKeys>
    </View>
  );
}
