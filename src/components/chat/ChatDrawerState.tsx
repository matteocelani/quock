// The chats drawer's non-list states: a quiet icon tile with text and one action (empty, couldn't load, no results), and the loading skeleton.

import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { componentLayout } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import type { LucideIcon } from "lucide-react-native";

export interface ChatDrawerStateProps {
  icon: LucideIcon;
  // Headline above the message; omitted when the message alone says it (the empty state).
  title?: string;
  // Title weight follows the frame: the error reads as title-3, no-results as headline.
  isTitleLarge?: boolean;
  message: string;
  // True when the message is the only line and so reads as body text, not as a caption.
  isMessageBody?: boolean;
  action?: React.ReactNode;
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
  bottomInset = 24,
  testID,
}: ChatDrawerStateProps): React.ReactElement {
  const colors = useThemeColors();
  const state = componentLayout.drawerState;
  return (
    <View
      className="flex-1 items-center justify-center"
      style={{ paddingHorizontal: state.padX, paddingBottom: bottomInset, gap: state.gap }}
      testID={testID}
    >
      <View
        className="items-center justify-center bg-surface-raised-card"
        style={{
          width: state.tileSize,
          height: state.tileSize,
          borderRadius: state.tileRadius,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.separator,
        }}
      >
        <Icon size={state.iconSize} color={colors.labelSecondary} strokeWidth={1.8} />
      </View>
      <View className="items-center" style={{ gap: 4 }}>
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
      {action}
    </View>
  );
}

// Section label and row widths from the frame, so the placeholder keeps the list's rhythm.
const SKELETON_SECTIONS: readonly { label: number; rows: readonly number[] }[] = [
  { label: 46, rows: [176, 138, 204] },
  { label: 64, rows: [150, 192] },
  { label: 92, rows: [210, 124, 168, 186, 142, 198, 160] },
];

// Fill-secondary pills in the list's own rhythm, while the chats are read from the database.
export function ChatListSkeleton(): React.ReactElement {
  const rowHeight = componentLayout.drawerState.skeletonRowHeight;
  return (
    <View testID="chats-skeleton" accessibilityLabel="Loading chats" accessibilityRole="progressbar">
      {SKELETON_SECTIONS.map((section, index) => (
        <View key={section.label}>
          <View
            className="bg-fill-secondary"
            style={{
              width: section.label,
              height: 10,
              borderRadius: 999,
              marginLeft: componentLayout.listSection.insetX,
              marginTop: index === 0 ? 16 : 24,
              marginBottom: 12,
            }}
          />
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
              <View className="bg-fill-secondary" style={{ width, height: rowHeight, borderRadius: 999 }} />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}
