// The top of the chats drawer: the "Chats" title with its New chat orb, and the search field, which gains a Cancel while
// it is in use.

import React from "react";
import { View } from "react-native";
import PanelLeft from "lucide-react-native/icons/panel-left";
import SquarePen from "lucide-react-native/icons/square-pen";
import { OrbButton } from "@/components/patterns/OrbButton";
import { Heading } from "@/components/ui/Heading";
import { HStack } from "@/components/ui/HStack";
import { Link } from "@/components/ui/Link";
import { SearchInput } from "@/components/ui/SearchInput";
import { useShellStore } from "@/lib/stores/shell.store";
import { componentLayout, size } from "@/lib/design/tokens";
import { useDevice } from "@/lib/device/DeviceProvider";
import { useTextScale } from "@/lib/device/textScale";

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
  // On regular width New chat is the toolbar's and the panel holds its own toggle; without it (a sidebar that cannot be
  // put away) the title stands alone.
  onHideSidebar?: () => void;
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
  onHideSidebar,
}: ChatDrawerHeaderProps): React.ReactElement {
  // ⌘F on a hardware keyboard lands here, in the field.
  const searchFocusSignal = useShellStore((s) => s.chatSearchFocusSignal);
  const { bar, margin, sidebar, sizeClass } = useDevice();
  const { isLarge: isLargeText } = useTextScale();
  const toggle =
    onHideSidebar === undefined ? null : (
      <OrbButton icon={PanelLeft} onPress={onHideSidebar} accessibilityLabel="Hide sidebar" testID="chats-hide" />
    );
  // Beside the Duo's rail the window is short, so the toggle shares the title's row; elsewhere it has a row like the toolbar's.
  const isToggleInline = bar.placement === "rail";
  return (
    <View
      style={{
        paddingHorizontal: margin,
        paddingBottom: LAYOUT.headerPadBottom,
        gap: LAYOUT.headerGap,
      }}
    >
      {isToggleInline || toggle === null ? null : <View className="items-start">{toggle}</View>}
      <HStack gap={LAYOUT.titleGap} style={{ minHeight: size.hitTargetMin }}>
        {isToggleInline ? toggle : null}
        <Heading variant="title2" weight="bold" className="flex-1" style={{ letterSpacing: LAYOUT.titleTracking }}>
          Chats
        </Heading>
        {sizeClass === "compact" ? (
          <OrbButton icon={SquarePen} iconSize="xl" onPress={onNewChat} accessibilityLabel="New chat" testID="chats-new" />
        ) : null}
      </HStack>
      <HStack gap={LAYOUT.headerGap}>
        <View className="flex-1">
          <SearchInput
            value={query}
            onChangeText={onQueryChange}
            placeholder={isLargeText || sidebar.width < LAYOUT.fullPlaceholderMinWidth ? "Search chats" : "Search chats and messages"}
            onFocus={(): void => onSearchFocusChange(true)}
            onBlur={(): void => onSearchFocusChange(false)}
            isDisabled={isSearchDisabled}
            autoFocus={isSearchAutoFocused}
            focusSignal={searchFocusSignal}
            testID="chats-search"
          />
        </View>
        {isSearchMode ? (
          // A bar button: it stops growing with the search field's text, as iOS caps its bars.
          <Link variant="body" weight="regular" cap="searchField" onPress={onCancelSearch} accessibilityLabel="Cancel search" testID="chats-search-cancel">
            Cancel
          </Link>
        ) : null}
      </HStack>
    </View>
  );
}
