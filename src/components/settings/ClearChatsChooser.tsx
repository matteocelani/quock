// Clear chats as an action sheet (no grabber, no ×): the two destructive choices first, Cancel apart at the bottom.
// The sheet is the confirmation, so a choice deletes straight away.

import clsx from "clsx";
import React from "react";
import { ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Pressable } from "@/components/ui/Pressable";
import { Sheet } from "@/components/layout/Sheet";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { boxShadow, componentLayout } from "@/lib/design/tokens";
import { formatClearChatsMessage } from "@/modules/settings/lib/settingsSummary";

const A = componentLayout.actionSheet;
const MESSAGE = componentLayout.actionSheetMessage;

interface SheetActionProps {
  label: string;
  onPress: () => void;
  isDestructive?: boolean;
  isBold?: boolean;
  hasSeparator?: boolean;
  testID?: string;
}
function SheetAction({
  label,
  onPress,
  isDestructive = false,
  isBold = false,
  hasSeparator = false,
  testID,
}: SheetActionProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <View>
      <Pressable onPress={onPress} accessibilityLabel={label} testID={testID}>
        <View className="items-center justify-center px-4" style={{ minHeight: A.rowHeight }}>
          <Text
            className={clsx(
              "font-sans text-title-3 text-center",
              isDestructive ? "text-destructive" : "text-foreground",
              isBold && "font-semibold",
            )}
          >
            {label}
          </Text>
        </View>
      </Pressable>
      {/* The separator lies inside the 56pt action, as the frames draw it. */}
      {hasSeparator ? (
        <View
          pointerEvents="none"
          className="absolute left-0 right-0 top-0"
          style={{ height: componentLayout.listSection.stroke, backgroundColor: colors.separator }}
        />
      ) : null}
    </View>
  );
}

export interface ClearChatsChooserProps {
  visible: boolean;
  mineBytes: number;
  deviceBytes: number;
  onChooseMine: () => void;
  onChooseDevice: () => void;
  onCancel: () => void;
}

// design: 50-settings.html#Settings · clear chats
export function ClearChatsChooser({
  visible,
  mineBytes,
  deviceBytes,
  onChooseMine,
  onChooseDevice,
  onCancel,
}: ClearChatsChooserProps): React.ReactElement {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const bottom = Math.max(insets.bottom, A.bottomInset);
  const cardStyle = { borderRadius: A.radius, boxShadow: boxShadow.actionSheet } as const;
  return (
    <Sheet visible={visible} onClose={onCancel} snapPoints={[]} layout="bare" isScrimBlurred={false} testID="clear-chats-chooser">
      <View
        // At accessibility sizes the choices can outgrow the display: they scroll under the status bar, Cancel stays put.
        style={{
          marginHorizontal: A.sideInset,
          marginBottom: bottom,
          maxHeight: windowHeight - insets.top - bottom,
          gap: A.gap,
        }}
        accessibilityViewIsModal
      >
        {/* The lift sits on an unclipped wrapper: Fabric drops an outset box shadow under overflow hidden. */}
        <View className="shrink bg-surface-raised-card" style={cardStyle}>
          <ScrollView className="shrink" style={{ borderRadius: A.radius }} bounces={false} showsVerticalScrollIndicator={false}>
            <View
              className="items-center"
              style={{
                paddingTop: MESSAGE.padTop,
                paddingBottom: MESSAGE.padBottom,
                paddingHorizontal: MESSAGE.padX,
                gap: MESSAGE.gap,
              }}
            >
              <Text className="font-sans font-semibold text-footnote text-label-secondary text-center" accessibilityRole="header">
                Clear chats
              </Text>
              <Text className="font-sans text-footnote text-label-secondary text-center">
                {formatClearChatsMessage(mineBytes, deviceBytes)}
              </Text>
            </View>
            <SheetAction label="Delete My Chats" onPress={onChooseMine} isDestructive hasSeparator testID="clear-mine" />
            <SheetAction
              label="Delete All Chats on This iPhone"
              onPress={onChooseDevice}
              isDestructive
              hasSeparator
              testID="clear-device"
            />
          </ScrollView>
        </View>
        <View className="bg-surface-raised-card" style={cardStyle}>
          <View className="overflow-hidden" style={{ borderRadius: A.radius }}>
            <SheetAction label="Cancel" onPress={onCancel} isBold testID="clear-cancel" />
          </View>
        </View>
      </View>
    </Sheet>
  );
}
