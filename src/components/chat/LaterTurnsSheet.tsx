// Action sheet shown before a retry or an edit rewrites an older turn: delete what follows, or branch and keep this chat.

import clsx from "clsx";
import React, { useEffect } from "react";
import { Keyboard, Modal, Pressable as RNPressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Pressable } from "@/components/ui/Pressable";
import { boxShadow, componentLayout } from "@/lib/design/tokens";
import { useTheme, useThemeColors } from "@/lib/theme/ThemeContext";
import type { LaterTurnsCopy } from "@/modules/chat/lib/laterTurnsCopy";

export interface LaterTurnsSheetProps {
  visible: boolean;
  copy: LaterTurnsCopy;
  onDeleteLater: () => void;
  onBranch: () => void;
  onCancel: () => void;
}

// The frame rounds this sheet's cards at 28, a step past the shared action sheet's 26.
const CARD_RADIUS = 28;
const SHEET = componentLayout.actionSheet;
const MESSAGE_PAD_TOP = 16;
const MESSAGE_PAD_BOTTOM = 14;

// design: 20-conversation.html#Conversation · retry older reply
export function LaterTurnsSheet({
  visible,
  copy,
  onDeleteLater,
  onBranch,
  onCancel,
}: LaterTurnsSheetProps): React.ReactElement {
  const { resolved } = useTheme();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  // The edit that asked is still in a focused field: the sheet stands over the resting composer, as the frame draws it.
  useEffect(() => {
    if (visible) Keyboard.dismiss();
  }, [visible]);
  const cardStyle = {
    borderRadius: CARD_RADIUS,
    backgroundColor: colors.surfaceRaisedCard,
    boxShadow: boxShadow.sheet[resolved],
  } as const;
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      statusBarTranslucent
    >
      <View className="flex-1 justify-end">
        <RNPressable
          className="absolute inset-0"
          // An action sheet dims like a sheet, lighter than an alert's scrim (the frame's scrim-sheet).
          style={{ backgroundColor: colors.scrimSheet }}
          onPress={onCancel}
          accessibilityLabel="Cancel"
          accessibilityRole="button"
        />
        <View
          style={{
            marginBottom: Math.max(insets.bottom, SHEET.bottomInset),
            marginHorizontal: SHEET.sideInset,
            gap: SHEET.gap,
          }}
          testID="later-turns-sheet"
          accessibilityViewIsModal
        >
          <View style={[cardStyle, { overflow: "hidden" }]}>
            <View className="items-center px-6" style={{ paddingTop: MESSAGE_PAD_TOP, paddingBottom: MESSAGE_PAD_BOTTOM }}>
              <Text className="font-sans text-footnote text-label-secondary text-center" accessibilityRole="header">
                {copy.message}
              </Text>
            </View>
            <SheetRow
              label={copy.deleteLabel}
              labelClass="text-destructive"
              onPress={onDeleteLater}
              hairline={colors.separator}
              testID="later-turns-delete"
            />
            <SheetRow
              label={copy.branchLabel}
              labelClass="text-foreground"
              onPress={onBranch}
              hairline={colors.separator}
              testID="later-turns-branch"
            />
          </View>
          <View style={cardStyle}>
            <Pressable onPress={onCancel} testID="later-turns-cancel">
              <View className="items-center justify-center px-6 py-2" style={{ minHeight: SHEET.rowHeight }}>
                <Text className="font-sans text-body font-semibold text-foreground text-center">
                  Cancel
                </Text>
              </View>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

interface SheetRowProps {
  label: string;
  labelClass: string;
  onPress: () => void;
  hairline: string;
  testID: string;
}

function SheetRow({
  label,
  labelClass,
  onPress,
  hairline,
  testID,
}: SheetRowProps): React.ReactElement {
  return (
    <View
      style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: hairline }}
    >
      <Pressable onPress={onPress} testID={testID}>
        <View className="items-center justify-center px-6 py-2" style={{ minHeight: SHEET.rowHeight }}>
          <Text className={clsx("font-sans text-body text-center", labelClass)}>{label}</Text>
        </View>
      </Pressable>
    </View>
  );
}
