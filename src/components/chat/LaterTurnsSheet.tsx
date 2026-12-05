// Action sheet shown before a retry or an edit rewrites an older turn: delete what follows, or branch and keep this chat.

import React, { useEffect } from "react";
import { Keyboard, Modal, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Heading } from "@/components/ui/Heading";
import { Pressable } from "@/components/ui/Pressable";
import { Text } from "@/components/ui/Text";
import type { Tone } from "@/components/ui/vocabulary";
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
        <Pressable
          className="absolute inset-0 flex-1"
          // An action sheet dims like a sheet, lighter than an alert's scrim (the frame's scrim-sheet).
          style={{ backgroundColor: colors.scrimSheet }}
          scale={1}
          onPress={onCancel}
          accessibilityLabel="Cancel"
        >
          {null}
        </Pressable>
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
              <Heading variant="footnote" tone="muted" className="text-center">
                {copy.message}
              </Heading>
            </View>
            <SheetRow
              label={copy.deleteLabel}
              tone="destructive"
              onPress={onDeleteLater}
              hairline={colors.separator}
              testID="later-turns-delete"
            />
            <SheetRow
              label={copy.branchLabel}
              tone="default"
              onPress={onBranch}
              hairline={colors.separator}
              testID="later-turns-branch"
            />
          </View>
          <View style={cardStyle}>
            <Pressable onPress={onCancel} testID="later-turns-cancel">
              <View className="items-center justify-center px-6 py-2" style={{ minHeight: SHEET.rowHeight }}>
                <Text weight="semibold" className="text-center">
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
  tone: Tone;
  onPress: () => void;
  hairline: string;
  testID: string;
}

function SheetRow({
  label,
  tone,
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
          <Text tone={tone} className="text-center">{label}</Text>
        </View>
      </Pressable>
    </View>
  );
}
