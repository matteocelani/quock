// The top of the chats drawer: the "Chats" title with its New chat orb, and the search field, which gains a Cancel while
// it is in use.

import React from "react";
import { View } from "react-native";
import SquarePen from "lucide-react-native/icons/square-pen";
import { GlassOrb } from "@/components/ui/GlassOrb";
import { Heading } from "@/components/ui/Heading";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Pressable } from "@/components/ui/Pressable";
import { SearchInput } from "@/components/ui/SearchInput";
import { Text } from "@/components/ui/Text";
import { useShellStore } from "@/lib/stores/shell.store";
import { componentLayout, size } from "@/lib/design/tokens";

export interface ChatDrawerHeaderProps {
  query: string;
  onQueryChange: (query: string) => void;
  isSearchMode: boolean;
  // Nothing to search yet (the empty list).
  isSearchDisabled: boolean;
  isSearchAutoFocused: boolean;
  onSearchFocusChange: (isFocused: boolean) => void;
  onCancelSearch: () => void;
  onNewChat: () => void;
}

const LAYOUT = componentLayout.drawer;

export function ChatDrawerHeader({
  query,
  onQueryChange,
  isSearchMode,
  isSearchDisabled,
  isSearchAutoFocused,
  onSearchFocusChange,
  onCancelSearch,
  onNewChat,
}: ChatDrawerHeaderProps): React.ReactElement {
  // ⌘F on a hardware keyboard lands here, in the field.
  const searchFocusSignal = useShellStore((s) => s.chatSearchFocusSignal);
  return (
    <View
      style={{
        paddingHorizontal: componentLayout.listSection.insetX,
        paddingBottom: LAYOUT.headerPadBottom,
        gap: LAYOUT.headerGap,
      }}
    >
      <HStack gap={LAYOUT.titleGap} style={{ minHeight: size.hitTargetMin }}>
        <Heading variant="title2" weight="bold" className="flex-1" style={{ letterSpacing: LAYOUT.titleTracking }}>
          Chats
        </Heading>
        <GlassOrb variant="regular" isInteractive onPress={onNewChat} borderRadius={999} accessibilityLabel="New chat" testID="chats-new">
          <View className="items-center justify-center" style={{ width: size.hitTargetMin, height: size.hitTargetMin }}>
            <Icon icon={SquarePen} size="xl" />
          </View>
        </GlassOrb>
      </HStack>
      <HStack gap={LAYOUT.headerGap}>
        <View className="flex-1">
          <SearchInput
            value={query}
            onChangeText={onQueryChange}
            placeholder="Search chats and messages"
            onFocus={(): void => onSearchFocusChange(true)}
            onBlur={(): void => onSearchFocusChange(false)}
            isDisabled={isSearchDisabled}
            autoFocus={isSearchAutoFocused}
            focusSignal={searchFocusSignal}
            testID="chats-search"
          />
        </View>
        {isSearchMode ? (
          <Pressable onPress={onCancelSearch} hasHaptic={false} accessibilityLabel="Cancel search" testID="chats-search-cancel">
            {/* A bar button: it stops growing with the search field's text, as iOS caps its bars. */}
            <Text tone="accent" cap="searchField">
              Cancel
            </Text>
          </Pressable>
        ) : null}
      </HStack>
    </View>
  );
}
