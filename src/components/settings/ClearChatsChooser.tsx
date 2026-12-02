// Bottom-anchored action sheet to pick + confirm what to clear (this account's chats vs all on the device); it
// IS the confirmation, so a tap deletes — rendered in Sheet's `overlays` slot so it centers against the display.

import React, { useState } from "react";
import { Pressable as RNPressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  SlideInDown,
  SlideOutDown,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Smartphone from "lucide-react-native/icons/smartphone";
import Trash2 from "lucide-react-native/icons/trash-2";
import User from "lucide-react-native/icons/user";
import { type LucideIcon } from "lucide-react-native";
import { Button } from "@/components/ui/Button";
import { Pressable } from "@/components/ui/Pressable";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { baseAnimationDurationMs } from "@/lib/design/motion";
import {
  componentLayout,
  iconSize,
  shadow,
  strokeWidth,
  zLayer,
} from "@/lib/design/tokens";
import { formatBytes } from "@/modules/chat/lib/formatBytes";

// formatBytes(0) returns "—" (right for list trailing-meta, wrong here): a choice row must read as a calm,
// explicit zero, never an ambiguous dash.
function sizeLabel(bytes: number): string {
  return bytes > 0 ? formatBytes(bytes) : "Empty";
}

interface ChoiceRowProps {
  icon: LucideIcon;
  label: string;
  hint: string;
  bytes: number;
  onPress: () => void;
  showDivider: boolean;
  testID?: string;
}
function ChoiceRow({
  icon: Icon,
  label,
  hint,
  bytes,
  onPress,
  showDivider,
  testID,
}: ChoiceRowProps): React.ReactElement {
  const colors = useThemeColors();
  // The design-system Pressable scales the row on press. Keep the press tint on a full-width layer BEHIND that scaling
  // content — a tint that scaled with it would pull in from the card edges and flash the white card on the sides.
  const [isPressed, setIsPressed] = useState(false);
  return (
    <View
      style={
        showDivider
          ? {
              borderBottomWidth: StyleSheet.hairlineWidth,
              borderBottomColor: colors.border,
            }
          : undefined
      }
    >
      {isPressed ? (
        <View
          pointerEvents="none"
          className="absolute inset-0"
          style={{ backgroundColor: colors.muted }}
        />
      ) : null}
      <Pressable
        onPress={onPress}
        onPressIn={(): void => setIsPressed(true)}
        onPressOut={(): void => setIsPressed(false)}
        accessibilityLabel={`${label}, ${sizeLabel(bytes)}. ${hint}`}
        testID={testID}
      >
        <View
          className="flex-row items-center gap-3.5 py-3.5"
          // Shares the ListRow grid: 16pt inset + 52pt regular-row floor.
          style={{
            paddingHorizontal: componentLayout.listSection.insetX,
            minHeight: componentLayout.listSection.rowHeightRegular,
          }}
        >
          <Icon
            size={iconSize.xl}
            color={colors.destructive}
            strokeWidth={strokeWidth.regular}
          />
          <View className="flex-1">
            <View className="flex-row items-center gap-2">
              <Text
                className="flex-1 font-sans text-body text-destructive"
                numberOfLines={1}
              >
                {label}
              </Text>
              <Text
                className="font-sans text-footnote text-muted-foreground"
                numberOfLines={1}
              >
                {sizeLabel(bytes)}
              </Text>
            </View>
            <Text
              className="mt-0.5 font-sans text-footnote text-muted-foreground"
              numberOfLines={1}
            >
              {hint}
            </Text>
          </View>
        </View>
      </Pressable>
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

  const cardShadow = {
    shadowColor: colors.shadow,
    shadowOpacity: shadow.dialog.opacity,
    shadowRadius: shadow.dialog.radius,
    shadowOffset: { width: 0, height: shadow.dialog.offsetY },
    elevation: shadow.dialog.elevation,
  };
  // Chooser shares the iOS 27 alert rounding so every centered dialog carries one radius.
  const cardRadius = componentLayout.alertDialog.cornerRadius;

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
        className="absolute inset-0 bg-scrim"
      />
      <Animated.View
        entering={SlideInDown.duration(baseAnimationDurationMs)}
        exiting={SlideOutDown.duration(baseAnimationDurationMs)}
        className="px-3 gap-2"
        style={{ paddingBottom: insets.bottom + componentLayout.composer.minBottomPad }}
        pointerEvents="box-none"
        accessibilityViewIsModal
      >
        <View
          className="bg-surface-raised-card overflow-hidden"
          style={[{ borderRadius: cardRadius }, cardShadow]}
        >
          <View className="items-center px-5 pt-6 pb-3.5 border-b border-border">
            <View className="mb-2.5">
              <Trash2
                size={iconSize.xl}
                color={colors.destructive}
                strokeWidth={strokeWidth.medium}
              />
            </View>
            <Text className="font-sans font-semibold text-headline text-foreground text-center">
              Clear chats
            </Text>
            <Text className="mt-1 font-sans text-footnote text-muted-foreground text-center">
              Choose what to delete. This can&apos;t be undone.
            </Text>
          </View>
          <ChoiceRow
            icon={User}
            label="My chats"
            hint="Only chats in this account"
            bytes={mineBytes}
            onPress={onChooseMine}
            showDivider
            testID="clear-scope-mine"
          />
          <ChoiceRow
            icon={Smartphone}
            label="All chats on this device"
            hint="Every account's chats on this phone"
            bytes={deviceBytes}
            onPress={onChooseDevice}
            showDivider={false}
            testID="clear-scope-device"
          />
        </View>
        {/* iOS action-sheet Cancel expressed through <Button> (AGENTS.md CTA rule): a ghost Button on a detached bg-card panel matching the options card; the semibold §11 label rides as a child node. */}
        <View
          className="bg-surface-raised-card"
          style={[{ borderRadius: cardRadius }, cardShadow]}
        >
          <Button
            variant="ghost"
            size="lg"
            fullWidth
            onPress={onCancel}
            testID="clear-chats-cancel"
          >
            <Text className="font-sans font-semibold text-body text-label">
              Cancel
            </Text>
          </Button>
        </View>
      </Animated.View>
    </Animated.View>
  );
}
