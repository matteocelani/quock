// Clear chats as an action sheet (no grabber, no ×): the two destructive choices first, Cancel apart at the bottom.
// The sheet is the confirmation, so a choice deletes straight away.

import React from "react";
import { Pressable as RNPressable, Text, View } from "react-native";
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Pressable } from "@/components/ui/Pressable";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { baseAnimationDurationMs } from "@/lib/design/motion";
import { componentLayout, shadow, zLayer } from "@/lib/design/tokens";
import { formatClearChatsMessage } from "@/modules/settings/lib/settingsSummary";

interface SheetActionProps {
  label: string;
  onPress: () => void;
  isDestructive?: boolean;
  isBold?: boolean;
  testID?: string;
}
function SheetAction({
  label,
  onPress,
  isDestructive = false,
  isBold = false,
  testID,
}: SheetActionProps): React.ReactElement {
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      testID={testID}
      className="items-center justify-center px-4"
      style={{ minHeight: componentLayout.actionSheet.rowHeight }}
    >
      <Text
        className={`font-sans text-title-3 text-center ${isDestructive ? "text-destructive" : "text-label"} ${isBold ? "font-semibold" : ""}`}
      >
        {label}
      </Text>
    </Pressable>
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

export function ClearChatsChooser({
  visible,
  mineBytes,
  deviceBytes,
  onChooseMine,
  onChooseDevice,
  onCancel,
}: ClearChatsChooserProps): React.ReactElement | null {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  if (!visible) return null;
  const layout = componentLayout.actionSheet;
  const cardShadow = {
    shadowColor: colors.shadow,
    shadowOpacity: shadow.dialog.opacity,
    shadowRadius: shadow.dialog.radius,
    shadowOffset: { width: 0, height: shadow.dialog.offsetY },
    elevation: shadow.dialog.elevation,
  };
  // The separator lies inside the 56pt action, as the frames draw it.
  const separator = (
    <View
      pointerEvents="none"
      className="absolute left-0 right-0 top-0"
      style={{ height: componentLayout.listSection.stroke, backgroundColor: colors.separator }}
    />
  );
  return (
    <Animated.View
      entering={FadeIn.duration(baseAnimationDurationMs)}
      exiting={FadeOut.duration(baseAnimationDurationMs)}
      className="absolute inset-0 justify-end"
      style={{ zIndex: zLayer.dialog }}
      testID="clear-chats-chooser"
    >
      <RNPressable
        accessibilityRole="button"
        accessibilityLabel="Dismiss"
        onPress={onCancel}
        className="absolute inset-0"
        style={{ backgroundColor: colors.scrimSheet }}
      />
      <Animated.View
        entering={SlideInDown.duration(baseAnimationDurationMs)}
        exiting={SlideOutDown.duration(baseAnimationDurationMs)}
        style={{
          paddingHorizontal: layout.sideInset,
          paddingBottom: Math.max(insets.bottom, layout.bottomInset),
          gap: layout.gap,
        }}
        pointerEvents="box-none"
        accessibilityViewIsModal
      >
        <View
          className="bg-surface-raised-card overflow-hidden"
          style={[{ borderRadius: layout.radius }, cardShadow]}
        >
          <View
            className="items-center"
            style={{ paddingTop: 14, paddingBottom: 12, paddingHorizontal: 20, gap: 2 }}
          >
            <Text className="font-sans font-semibold text-footnote text-label-secondary text-center">
              Clear chats
            </Text>
            <Text className="font-sans text-footnote text-label-secondary text-center">
              {formatClearChatsMessage(mineBytes, deviceBytes)}
            </Text>
          </View>
          <View>
            <SheetAction label="Delete My Chats" onPress={onChooseMine} isDestructive testID="clear-mine" />
            {separator}
          </View>
          <View>
            <SheetAction
              label="Delete All Chats on This iPhone"
              onPress={onChooseDevice}
              isDestructive
              testID="clear-device"
            />
            {separator}
          </View>
        </View>
        <View
          className="bg-surface-raised-card overflow-hidden"
          style={[{ borderRadius: layout.radius }, cardShadow]}
        >
          <SheetAction label="Cancel" onPress={onCancel} isBold testID="clear-cancel" />
        </View>
      </Animated.View>
    </Animated.View>
  );
}
