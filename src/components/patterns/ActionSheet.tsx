// The action sheet's cards (no grabber, no ×): the message and the choices, Cancel apart below. Choosing is the
// confirmation, so a choice acts at once. A caller presents it in `<Sheet layout="bare">`, as patterns never present.

import React, { useEffect } from "react";
import { Keyboard, ScrollView, View } from "react-native";
import { Pressable } from "@/components/ui/Pressable";
import { Text, type TextVariant } from "@/components/ui/Text";
import type { Tone } from "@/components/ui/vocabulary";
import { useDevice } from "@/lib/device/DeviceProvider";
import { boxShadow, componentLayout } from "@/lib/design/tokens";
import { useTheme, useThemeColors } from "@/lib/theme/ThemeContext";

const A = componentLayout.actionSheet;

export interface ActionSheetAction {
  label: string;
  onPress: () => void;
  tone?: Extract<Tone, "default" | "destructive">;
  testID?: string;
}

export interface ActionSheetProps {
  // A bold first line over the message (Settings' "Clear chats"); a conversation's sheet says it in the message alone.
  title?: string;
  message: string;
  actions: readonly ActionSheetAction[];
  onCancel: () => void;
  // lg = Settings' 20pt choices; md = the body-size choices a conversation asks with.
  size?: "md" | "lg";
  testID?: string;
  cancelTestID?: string;
}

const LABEL_VARIANT: Record<"md" | "lg", TextVariant> = { md: "body", lg: "title3" };

interface ChoiceProps {
  label: string;
  onPress: () => void;
  tone: Extract<Tone, "default" | "destructive">;
  size: "md" | "lg";
  isBold?: boolean;
  hasSeparator?: boolean;
  testID?: string;
}

function Choice({ label, onPress, tone, size, isBold = false, hasSeparator = false, testID }: ChoiceProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <View>
      <Pressable onPress={onPress} accessibilityLabel={label} testID={testID}>
        <View className="items-center justify-center" style={{ minHeight: A.rowHeight, paddingHorizontal: A[size].rowPadX }}>
          <Text variant={LABEL_VARIANT[size]} tone={tone} weight={isBold ? "semibold" : undefined} className="text-center">
            {label}
          </Text>
        </View>
      </Pressable>
      {/* The separator lies inside the 56pt choice, as the frames draw it. */}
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

// design: 50-settings.html#Settings · clear chats
// design: 20-conversation.html#Conversation · retry older reply
export function ActionSheet({
  title,
  message,
  actions,
  onCancel,
  size = "md",
  testID,
  cancelTestID,
}: ActionSheetProps): React.ReactElement {
  const { resolved } = useTheme();
  const { insets, window } = useDevice();
  const recipe = A[size];
  const bottom = Math.max(insets.bottom, A.bottomInset);
  const cardStyle = {
    borderRadius: recipe.radius,
    boxShadow: size === "lg" ? boxShadow.actionSheet : boxShadow.sheet[resolved],
  } as const;
  // An edit that asked is still in a focused field: the sheet stands over the resting composer, as the frames draw it.
  useEffect(() => {
    Keyboard.dismiss();
  }, []);
  return (
    <View
      // At accessibility sizes the choices can outgrow the display: they scroll under the status bar, Cancel stays put.
      style={{ marginHorizontal: A.sideInset, marginBottom: bottom, maxHeight: window.height - insets.top - bottom, gap: A.gap }}
      accessibilityViewIsModal
      testID={testID}
    >
      {/* The lift sits on an unclipped wrapper: Fabric drops an outset box shadow under overflow hidden. */}
      <View className="shrink bg-surface-raised-card" style={cardStyle}>
        <ScrollView className="shrink" style={{ borderRadius: recipe.radius }} bounces={false} showsVerticalScrollIndicator={false}>
          <View
            className="items-center"
            style={{
              paddingTop: recipe.message.padTop,
              paddingBottom: recipe.message.padBottom,
              paddingHorizontal: recipe.message.padX,
              gap: recipe.message.gap,
            }}
          >
            {title !== undefined ? (
              <Text variant="footnote" weight="semibold" tone="muted" className="text-center" accessibilityRole="header">
                {title}
              </Text>
            ) : null}
            <Text
              variant="footnote"
              tone="muted"
              className="text-center"
              {...(title === undefined ? { accessibilityRole: "header" as const } : {})}
            >
              {message}
            </Text>
          </View>
          {actions.map((action) => (
            <Choice
              key={action.label}
              label={action.label}
              onPress={action.onPress}
              tone={action.tone ?? "default"}
              size={size}
              hasSeparator
              testID={action.testID}
            />
          ))}
        </ScrollView>
      </View>
      <View className="bg-surface-raised-card" style={cardStyle}>
        <View className="overflow-hidden" style={{ borderRadius: recipe.radius }}>
          <Choice label="Cancel" onPress={onCancel} tone="default" size={size} isBold testID={cancelTestID} />
        </View>
      </View>
    </View>
  );
}
