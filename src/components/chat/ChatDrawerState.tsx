// The chats drawer's non-list states: a quiet icon tile with text and one action (empty, couldn't load, no results), and the loading skeleton.

import React from "react";
import { ScrollView, Text, View } from "react-native";
import { Tile } from "@/components/ui/Tile";
import { componentLayout, strokeWidth } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import type { LucideIcon } from "lucide-react-native";

export interface ChatDrawerStateProps {
  // The quiet tile above the text.
  icon?: LucideIcon;
  // Headline above the message; omitted when the message alone says it (the empty state).
  title?: string;
  // Title weight follows the frame: the error reads as title-3, no-results as headline.
  isTitleLarge?: boolean;
  message: string;
  // True when the message is the only line and so reads as body text, not as a caption.
  isMessageBody?: boolean;
  action?: React.ReactNode;
  // Space between the tile, the text and the action: drawerState.gap by default, emptyGap for the lone-message list.
  gap?: number;
  // Extra air above the action, on top of the gap.
  actionTop?: number;
  // Bottom air so the group sits above the keyboard rather than behind it.
  bottomInset?: number;
  testID?: string;
}

export function ChatDrawerState({
  icon: Icon,
  title,
  isTitleLarge = false,
  message,
  isMessageBody = false,
  action,
  gap,
  actionTop = 0,
  bottomInset = componentLayout.drawerState.bottomPad,
  testID,
}: ChatDrawerStateProps): React.ReactElement {
  const colors = useThemeColors();
  const state = componentLayout.drawerState;
  return (
    // Centred in the list's place; at accessibility sizes the group can outgrow it, and then it scrolls.
    <ScrollView
      className="flex-1"
      contentContainerStyle={{
        flexGrow: 1,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: state.padX,
        paddingBottom: bottomInset,
        gap: gap ?? state.gap,
      }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      testID={testID}
    >
      {Icon !== undefined ? (
        <Tile size="sm" isRaised>
          <Icon size={state.iconSize} color={colors.labelSecondary} strokeWidth={strokeWidth.medium} />
        </Tile>
      ) : null}
      <View className="items-center" style={{ gap: state.textGap }}>
        {title !== undefined ? (
          <Text
            className={
              isTitleLarge
                ? "font-sans font-semibold text-title-3 text-foreground text-center"
                : "font-sans font-semibold text-headline text-foreground text-center"
            }
          >
            {title}
          </Text>
        ) : null}
        <Text
          className={
            isMessageBody
              ? "font-sans text-body text-label-secondary text-center"
              : "font-sans text-subhead text-label-secondary text-center"
          }
        >
          {message}
        </Text>
      </View>
      {action !== undefined ? <View style={{ marginTop: actionTop }}>{action}</View> : null}
    </ScrollView>
  );
}

// Section label and row widths from the frame, so the placeholder keeps the list's rhythm.
const SKELETON_SECTIONS: readonly { label: number; rows: readonly number[] }[] = [
  { label: 46, rows: [176, 138, 204] },
  { label: 64, rows: [150, 192] },
  { label: 92, rows: [210, 124, 168, 186, 142, 198, 160] },
];

// Fill-secondary pills in the list's own rhythm, while the chats are read from the database.
// design: 40-chats.html#Chats · loading
export function ChatListSkeleton(): React.ReactElement {
  const rowHeight = componentLayout.drawerState.skeletonRowHeight;
  return (
    <View testID="chats-skeleton" accessibilityLabel="Loading chats" accessibilityRole="progressbar">
      {SKELETON_SECTIONS.map((section, index) => (
        <View key={section.label}>
          <View
            className="justify-center"
            style={{
              height: componentLayout.drawerState.skeletonSectionHeight,
              paddingHorizontal: componentLayout.drawer.sectionInsetX,
              marginTop: index === 0 ? componentLayout.drawer.sectionTopFirst : componentLayout.drawer.sectionTop,
              marginBottom: componentLayout.drawer.sectionBottom,
            }}
          >
            <View
              className="bg-fill-secondary rounded-full"
              style={{ width: section.label, height: componentLayout.drawerState.skeletonLabelHeight }}
            />
          </View>
          {section.rows.map((width, rowIndex) => (
            <View
              key={`${section.label}-${rowIndex}`}
              className="justify-center"
              style={{
                marginHorizontal: componentLayout.drawer.rowInset,
                minHeight: componentLayout.drawer.rowMinHeight,
                paddingHorizontal: componentLayout.drawer.rowPadX,
              }}
            >
              <View className="bg-fill-secondary rounded-full" style={{ width, height: rowHeight }} />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}
