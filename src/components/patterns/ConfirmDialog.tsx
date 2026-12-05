// Absolute-overlay dialog — render inside a Sheet `overlays` slot so `inset-0` resolves to the full display.

import clsx from "clsx";
import React, { useEffect } from "react";
import {
  BackHandler,
  Pressable as RNPressable,
  Text,
  TextInput,
  View,
} from "react-native";
import CircleX from "lucide-react-native/icons/circle-x";
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useDevice } from "@/lib/device/DeviceProvider";
import { useTheme, useThemeColors } from "@/lib/theme/ThemeContext";
import { baseAnimationDurationMs, surfaceSpring } from "@/lib/design/motion";
import { Pressable } from "@/components/ui/Pressable";
import {
  boxShadow,
  componentLayout,
  iconSize,
  motion,
  strokeWidth,
  zLayer,
} from "@/lib/design/tokens";

export interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  // When provided, renders a single-line input above the actions (e.g. rename flow). Value is controlled by the caller.
  inputValue?: string;
  onChangeInput?: (value: string) => void;
  inputPlaceholder?: string;
  inputMaxLength?: number;
  // The keyboard's Done confirms, as an iOS rename alert does; it is off while the confirm action is.
  isSubmitOnDone?: boolean;
  confirmDisabled?: boolean;
  // "stacked" puts the confirm action above the cancel one, for labels too long to share a row.
  actionLayout?: "inline" | "stacked";
  // Lines the title may take before it is cut; one unless the title is a sentence.
  titleLines?: number;
  testID?: string;
}

interface AlertActionProps {
  label: string;
  onPress: () => void;
  surfaceClass: string;
  labelClass: string;
  disabled?: boolean;
  isStacked?: boolean;
}
// iOS 27 alert action pill — the 48pt alert tier sits between Button md/lg, so the alert owns its
// action recipe as the one sanctioned exception to the <Button>-for-CTAs rule (AGENTS.md §How to add things).
function AlertAction({
  label,
  onPress,
  surfaceClass,
  labelClass,
  disabled = false,
  isStacked = false,
}: AlertActionProps): React.ReactElement {
  return (
    // Surface lives on the wrapper: Pressable paints className on two nested views, which would double a translucent fill.
    <View
      className={clsx(!isStacked && "flex-1", "rounded-full overflow-hidden", surfaceClass)}
      // Every alert action takes the 48pt alert tier, stacked or side by side (the kit's q-dialog actions).
      style={{ height: componentLayout.alertDialog.buttonHeight }}
    >
      <Pressable
        onPress={onPress}
        isDisabled={disabled}
        className="flex-1 items-center justify-center"
      >
        <Text className={clsx("font-sans font-semibold text-body", labelClass)}>
          {label}
        </Text>
      </Pressable>
    </View>
  );
}

export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive = false,
  onConfirm,
  onCancel,
  inputValue,
  onChangeInput,
  inputPlaceholder,
  inputMaxLength,
  isSubmitOnDone = false,
  confirmDisabled = false,
  actionLayout = "inline",
  titleLines = 1,
  testID,
}: ConfirmDialogProps): React.ReactElement | null {
  const { resolved } = useTheme();
  const colors = useThemeColors();
  const field = componentLayout.alertDialog.field;
  // Centred in the alert region, which keeps it out of a fold: the trailing half of a book, the top half of a table.
  const { alert } = useDevice().regions;
  const D = componentLayout.alertDialog;
  // Card scales from motion.scaleDialogFrom to 1 on a spring, giving the modal a confident pop on entrance.
  const scale = useSharedValue(visible ? 1 : motion.scaleDialogFrom);
  const cardOpacity = useSharedValue(visible ? 1 : 0);
  useEffect(() => {
    scale.value = withSpring(
      visible ? 1 : motion.scaleDialogFrom,
      surfaceSpring,
    );
    cardOpacity.value = withTiming(visible ? 1 : 0, {
      duration: baseAnimationDurationMs,
    });
  }, [visible, scale, cardOpacity]);
  // Drawn inline over a page, the dialog takes Android's back itself, or back would pop the page under it.
  useEffect(() => {
    if (!visible) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", (): boolean => {
      onCancel();
      return true;
    });
    return () => {
      subscription.remove();
    };
  }, [visible, onCancel]);
  const cardAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: cardOpacity.value,
  }));
  if (!visible) return null;
  const cancelAction = (
    <AlertAction
      label={cancelLabel}
      onPress={onCancel}
      surfaceClass="bg-fill-secondary"
      labelClass="text-label"
      isStacked={actionLayout === "stacked"}
    />
  );
  return (
    <Animated.View
      entering={FadeIn.duration(baseAnimationDurationMs)}
      exiting={FadeOut.duration(baseAnimationDurationMs)}
      className="absolute inset-0"
      style={{ zIndex: zLayer.dialog }}
      pointerEvents="auto"
      // On the card this only hid the scrim; the sheet behind stayed in the VoiceOver tree.
      accessibilityViewIsModal
      accessibilityLiveRegion="polite"
      testID={testID}
    >
      <RNPressable
        accessibilityRole="button"
        accessibilityLabel="Dismiss dialog"
        onPress={onCancel}
        className="absolute inset-0 bg-scrim"
      />
      <View className="absolute items-center justify-center px-6" style={{ left: alert.x, top: alert.y, width: alert.width, height: alert.height }} pointerEvents="box-none">
      <Animated.View
        // §11 alert carries the Sheet's shadow ring; it sits on this unclipped wrapper (radius matched so the hairline hugs the card curve) because the inner `overflow: hidden` card would clip it.
        style={[
          {
            width: "100%",
            maxWidth: Math.min(Math.max(alert.width * D.widthRatio, D.widthMin), D.widthMax),
            borderRadius: componentLayout.alertDialog.cornerRadius,
            boxShadow: boxShadow.sheet[resolved],
          },
          cardAnimatedStyle,
        ]}
        pointerEvents="box-none"
      >
        {/* Near-opaque card material — iOS 27 alerts stay readable over any underlying content (sheets, screens, photos); a frosted blur inside a Modal added weight without payoff. */}
        <View
          className="bg-surface-raised-card"
          style={{
            borderRadius: componentLayout.alertDialog.cornerRadius,
            overflow: "hidden",
          }}
        >
          <View style={{ padding: componentLayout.alertDialog.padding }}>
            {/* §11 text block spacing is exact pt from tokens — stock pt-2/mt-1/mt-4 silently miss the extracted values at the 14px rem. */}
            <View
              style={{
                paddingTop: componentLayout.alertDialog.blockPaddingTop,
                paddingHorizontal: componentLayout.alertDialog.blockPaddingX,
                paddingBottom:
                  onChangeInput === undefined
                    ? componentLayout.alertDialog.blockPaddingBottom
                    : componentLayout.alertDialog.blockGap,
                gap: componentLayout.alertDialog.blockGap,
              }}
            >
              <Text
                className="font-sans font-semibold text-headline text-label text-center"
                numberOfLines={titleLines}
              >
                {title}
              </Text>
              {message !== undefined ? (
                <Text className="font-sans text-subhead text-label-secondary text-center">
                  {message}
                </Text>
              ) : null}
            </View>
            {/* Outside the text block on purpose: Apple lines the field up with the action row. One line on the
                tertiary fill, focused as the alert opens, with a clear button while it holds text, as drawn. */}
            {onChangeInput !== undefined ? (
              <View
                className="flex-row items-center bg-fill-tertiary"
                style={{
                  height: field.height,
                  borderRadius: field.radius,
                  paddingLeft: field.padLeft,
                  paddingRight: field.padRight,
                  gap: field.gap,
                  marginTop: field.gapAbove - componentLayout.alertDialog.blockGap,
                  marginBottom: field.gapBelow,
                }}
              >
                <TextInput
                  value={inputValue ?? ""}
                  onChangeText={onChangeInput}
                  placeholder={inputPlaceholder}
                  placeholderTextColor={colors.labelTertiary}
                  {...(inputMaxLength !== undefined ? { maxLength: inputMaxLength } : {})}
                  {...(isSubmitOnDone
                    ? {
                        returnKeyType: "done" as const,
                        enablesReturnKeyAutomatically: true,
                        onSubmitEditing: (): void => {
                          if (!confirmDisabled) onConfirm();
                        },
                      }
                    : {})}
                  autoCapitalize="sentences"
                  autoFocus
                  selectTextOnFocus={false}
                  cursorColor={colors.primary}
                  selectionColor={colors.primary}
                  className="flex-1 font-sans text-body text-foreground"
                  testID="confirm-dialog-input"
                />
                {(inputValue ?? "").length > 0 ? (
                  <Pressable
                    onPress={(): void => onChangeInput("")}
                    hasHaptic={false}
                    accessibilityLabel="Clear text"
                    testID="confirm-dialog-input-clear"
                  >
                    <CircleX size={iconSize.lg} color={colors.labelTertiary} strokeWidth={strokeWidth.bold} />
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            <View
              className={actionLayout === "stacked" ? undefined : "flex-row"}
              style={{ gap: componentLayout.alertDialog.buttonGap }}
            >
              {actionLayout === "stacked" ? null : cancelAction}
              {/* Destructive role = red label on the neutral fill — iOS alerts never paint a solid red action. */}
              <AlertAction
                label={confirmLabel}
                onPress={onConfirm}
                disabled={confirmDisabled}
                isStacked={actionLayout === "stacked"}
                surfaceClass={destructive ? "bg-fill-secondary" : "bg-primary"}
                labelClass={
                  destructive ? "text-destructive" : "text-primary-foreground"
                }
              />
              {actionLayout === "stacked" ? cancelAction : null}
            </View>
          </View>
        </View>
      </Animated.View>
      </View>
    </Animated.View>
  );
}
