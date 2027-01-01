// A row of the sidebar: a chat or a search result. It answers the pointer with a wash and nothing else; what
// can be done to a chat is in its context menu.

import clsx from "clsx";
import React, { useState } from "react";
import { View } from "react-native";
import { useMacHover } from "@/components/mac/useMacHover";
import { HStack } from "@/components/ui/HStack";
import { Pressable } from "@/components/ui/Pressable";
import { Stack } from "@/components/ui/Stack";
import { Text } from "@/components/ui/Text";
import { TextField } from "@/components/ui/TextField";
import { macField, macSidebar } from "@/lib/design/tokens/components/mac";
import { MacControl } from "@/lib/mac/MacControl";
import { MacKeys, type MacKey } from "@/lib/mac/MacKeys";
import type { MacMenuItem } from "@/lib/mac/types";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import type { TextParts } from "@/modules/chat/lib/chatTimestamp";

const ROW = macSidebar.row;
const RENAME = macSidebar.rename;
const CANCEL_KEYS: readonly MacKey[] = ["escape"];

export interface MacSidebarRowProps {
  title: string;
  snippet?: TextParts | null;
  trailing?: React.ReactNode;
  isSelected: boolean;
  // The list has the keyboard: the selection wears the accent.
  isListFocused?: boolean;
  isStrong?: boolean;
  // What VoiceOver adds after the title: answering, unread.
  state?: string;
  contextMenu?: readonly MacMenuItem[];
  onItemPress?: (id: string) => void;
  onPress: () => void;
  testID?: string;
}

export const MacSidebarRow = React.memo(function MacSidebarRow({
  title,
  snippet,
  trailing,
  isSelected,
  isListFocused = false,
  isStrong = false,
  state,
  contextMenu,
  onItemPress,
  onPress,
  testID,
}: MacSidebarRowProps): React.ReactElement {
  const colors = useThemeColors();
  const [isHovered, onHoverChange] = useMacHover();
  const [isMenuOpen, setMenuOpen] = useState<boolean>(false);
  const isAccent = isSelected && isListFocused;
  const ink = isAccent ? { style: { color: colors.primaryForeground } } : {};
  const hasSnippet = snippet !== undefined && snippet !== null;
  return (
    <MacControl
      {...(contextMenu !== undefined ? { contextMenu } : {})}
      {...(onItemPress !== undefined ? { onItemPress } : {})}
      onHoverChange={onHoverChange}
      onContextMenuChange={setMenuOpen}
      tooltip={title}
      style={{ marginHorizontal: ROW.marginX }}
    >
      <Pressable
        onPress={onPress}
        scale={1}
        hasHaptic={false}
        accessibilityLabel={state === undefined ? title : `${title}, ${state}`}
        accessibilityState={{ selected: isSelected }}
        {...(testID !== undefined ? { testID } : {})}
      >
        <HStack
          className={clsx(isAccent ? "bg-primary" : isSelected ? "bg-mac-selection" : isHovered && "bg-mac-hover")}
          style={{
            height: hasSnippet ? ROW.tallHeight : ROW.height,
            paddingHorizontal: ROW.padX,
            borderRadius: ROW.radius,
            gap: ROW.gap,
          }}
        >
          <Stack className="flex-1" style={{ gap: ROW.snippetGap }}>
            <Text numberOfLines={1} weight={isStrong ? "semibold" : "regular"} {...ink}>
              {title}
            </Text>
            {hasSnippet ? (
              <Text variant="subhead" tone="muted" numberOfLines={1} {...ink}>
                {snippet.before}
                <Text variant="subhead" weight="semibold" {...ink}>
                  {snippet.match}
                </Text>
                {snippet.after}
              </Text>
            ) : null}
          </Stack>
          {trailing !== undefined ? (
            <View className="items-end" style={{ minWidth: ROW.slot }}>
              {trailing}
            </View>
          ) : null}
          {/* Which row the menu is about, as the system rings it in its own lists. */}
          {isMenuOpen ? (
            <View
              pointerEvents="none"
              className="absolute inset-0 border-primary"
              style={{ borderWidth: ROW.targetRing, borderRadius: ROW.radius }}
            />
          ) : null}
        </HStack>
      </Pressable>
    </MacControl>
  );
});

export interface MacRenameRowProps {
  title: string;
  onSave: (title: string) => void;
  onCancel: () => void;
}

// The title as a field, in the row's own place. Return saves, Esc leaves it as it was, and so does a click elsewhere
// when nothing was typed.
// design: 40-sidebar.mac.html#Mac · Sidebar · rename
export function MacRenameRow({ title, onSave, onCancel }: MacRenameRowProps): React.ReactElement {
  const [value, setValue] = useState<string>(title);
  const isDoneRef = React.useRef<boolean>(false);
  // Return brings the field's own text: on a fast one the last letter is not in the state yet.
  const finish = (isSaving: boolean, text: string = value): void => {
    if (isDoneRef.current) return;
    isDoneRef.current = true;
    const next = text.trim();
    if (isSaving && next.length > 0 && next !== title) onSave(next);
    else onCancel();
  };
  return (
    <MacKeys keys={CANCEL_KEYS} onKey={(): void => finish(false)} style={{ marginHorizontal: ROW.marginX }}>
      <View style={{ height: ROW.height, padding: RENAME.ring }}>
        <View
          pointerEvents="none"
          className="absolute inset-0 border-primary"
          style={{ borderWidth: RENAME.ring, borderRadius: ROW.radius, opacity: macField.ringOpacity }}
        />
        <View
          className="flex-1 justify-center bg-mac-composer"
          style={{ paddingHorizontal: RENAME.reach, borderRadius: RENAME.radius }}
        >
          <TextField
            value={value}
            onChangeText={setValue}
            onSubmit={(text): void => finish(true, text)}
            onBlur={(): void => finish(true)}
            autoFocus
            shouldSelectOnFocus
            hasSurface={false}
            accessibilityLabel="Chat title"
            testID="sidebar-rename"
          />
        </View>
      </View>
    </MacKeys>
  );
}
