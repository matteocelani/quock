// Action sheet shown before a retry or an edit rewrites an older turn: delete what follows, or branch and keep this chat.

import React, { useEffect } from "react";
import { Keyboard, Modal, Pressable as RNPressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Pressable } from "@/components/ui/Pressable";
import { boxShadow } from "@/lib/design/tokens";
import { useTheme, useThemeColors } from "@/lib/theme/ThemeContext";
import type { LaterTurnsCopy } from "@/modules/chat/lib/laterTurnsCopy";

export interface LaterTurnsSheetProps {
  visible: boolean;
  copy: LaterTurnsCopy;
  onDeleteLater: () => void;
  onBranch: () => void;
  onCancel: () => void;
}

// 8pt off the display edges and 8pt between the card and Cancel, per the frame.
const EDGE_INSET = 8;
const GROUP_GAP = 8;
const ROW_HEIGHT = 56;
const CARD_RADIUS = 28;
const MIN_BOTTOM = 34;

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
            marginBottom: Math.max(insets.bottom, MIN_BOTTOM),
            marginHorizontal: EDGE_INSET,
            gap: GROUP_GAP,
          }}
          testID="later-turns-sheet"
        >
          <View style={[cardStyle, { overflow: "hidden" }]}>
            <View className="items-center" style={{ paddingTop: 16, paddingBottom: 14, paddingHorizontal: 24 }}>
              <Text className="font-sans text-footnote text-label-secondary text-center">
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
            <Pressable
              onPress={onCancel}
              className="items-center justify-center"
              style={{ height: ROW_HEIGHT }}
              testID="later-turns-cancel"
            >
              <Text className="font-sans text-body font-semibold text-foreground">
                Cancel
              </Text>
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
      <Pressable
        onPress={onPress}
        className="items-center justify-center"
        style={{ height: ROW_HEIGHT }}
        testID={testID}
      >
        <Text className={`font-sans text-body ${labelClass}`}>{label}</Text>
      </Pressable>
    </View>
  );
}
