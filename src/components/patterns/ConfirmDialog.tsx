// Absolute-overlay dialog, centred in the alert region — render it over the whole window (a Sheet `overlays` slot,
// a page's overlays, or a Presenter) so the region lines up with the display.

import clsx from "clsx";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useReanimatedKeyboardAnimation } from "react-native-keyboard-controller";
import { useTheme, useThemeColors } from "@/lib/theme/ThemeContext";
import { baseAnimationDurationMs, surfaceSpring } from "@/lib/design/motion";
import { AlertField } from "@/components/patterns/AlertField";
import { Backdrop } from "@/components/ui/Backdrop";
import { Pressable } from "@/components/ui/Pressable";
import { Text } from "@/components/ui/Text";
import type { Tone } from "@/components/ui/vocabulary";
import { useDevice } from "@/lib/device/DeviceProvider";
import { keyboardOverlap, useKeyboardGap } from "@/lib/device/keyboardOverlap";
import { useDismissable } from "@/lib/hooks/useDismissable";
import { boxShadow, componentLayout, motion, zLayer } from "@/lib/design/tokens";

export interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  // destructive = a red label on the neutral fill; iOS alerts never paint a solid red action.
  tone?: Extract<Tone, "default" | "destructive">;
  onConfirm: () => void;
  onCancel: () => void;
  // When provided, renders a single-line input above the actions (e.g. rename flow). Value is controlled by the caller.
  inputValue?: string;
  onChangeInput?: (value: string) => void;
  inputPlaceholder?: string;
  inputMaxLength?: number;
  // The keyboard's Done confirms, as an iOS rename alert does; it is off while the confirm action is.
  isSubmitOnDone?: boolean;
  isConfirmDisabled?: boolean;
  // "stacked" puts the confirm action above the cancel one, for labels too long to share a row.
  actionLayout?: "inline" | "stacked";
  // Lines the title may take before it is cut; one unless the title is a sentence.
  titleLines?: number;
  testID?: string;
}

// The label's ink: the accent action's white, or a tone on the neutral fill.
type AlertInk = "onAccent" | "default" | "destructive";

interface AlertActionProps {
  label: string;
  onPress: () => void;
  ink: AlertInk;
  isDisabled?: boolean;
  isStacked?: boolean;
}
// iOS 27 alert action pill — the 48pt alert tier sits between Button md/lg, so the alert owns its
// action recipe, one of the sanctioned exceptions to the <Button>-for-CTAs rule (AGENTS.md §How to add things).
function AlertAction({ label, onPress, ink, isDisabled = false, isStacked = false }: AlertActionProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    // Surface lives on the wrapper: Pressable paints className on two nested views, which would double a translucent fill.
    <View
      className={clsx(!isStacked && "flex-1", "rounded-full overflow-hidden", ink === "onAccent" ? "bg-primary" : "bg-fill-secondary")}
      // Every alert action takes the 48pt alert tier, stacked or side by side (the kit's q-dialog actions).
      style={{ height: componentLayout.alertDialog.buttonHeight }}
    >
      <Pressable
        onPress={onPress}
        isDisabled={isDisabled}
        className="flex-1 items-center justify-center"
      >
        <Text
          weight="semibold"
          tone={ink === "destructive" ? "destructive" : "default"}
          style={ink === "onAccent" ? { color: colors.primaryForeground } : undefined}
        >
          {label}
        </Text>
      </Pressable>
    </View>
  );
}

export function ConfirmDialog({
  isOpen,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "default",
  onConfirm,
  onCancel,
  inputValue,
  onChangeInput,
  inputPlaceholder,
  inputMaxLength,
  isSubmitOnDone = false,
  isConfirmDisabled = false,
  actionLayout = "inline",
  titleLines = 1,
  testID,
}: ConfirmDialogProps): React.ReactElement | null {
  const { resolved } = useTheme();
  const { regions, window } = useDevice();
  const { alert } = regions;
  // An alert that types rides above the keyboard: the layer and the alert region end where the keyboard begins.
  const { height: keyboardOffset } = useReanimatedKeyboardAnimation();
  const keyboardGap = useKeyboardGap();
  const hasInput = onChangeInput !== undefined;
  // Held through the fade-out and unmounted after it: an `exiting` copy kept the last `pointerEvents="auto"` and, on
  // Fabric, stayed over the header taking its taps until the next commit swept it away.
  const [isMounted, setIsMounted] = useState<boolean>(isOpen);
  const isOpenRef = useRef<boolean>(isOpen);
  isOpenRef.current = isOpen;
  const unmount = useCallback((): void => {
    if (!isOpenRef.current) setIsMounted(false);
  }, []);
  const layerOpacity = useSharedValue(isOpen ? 1 : 0);
  useEffect(() => {
    if (isOpen) setIsMounted(true);
    layerOpacity.value = withTiming(isOpen ? 1 : 0, { duration: baseAnimationDurationMs }, (isFinished) => {
      "worklet";
      if (isFinished === true && !isOpen) runOnJS(unmount)();
    });
  }, [isOpen, layerOpacity, unmount]);
  const isRidingKeyboard = useSharedValue(hasInput);
  const alertTop = useSharedValue(alert.y);
  const alertBottom = useSharedValue(alert.y + alert.height);
  const windowHeight = useSharedValue(window.height);
  useEffect(() => {
    isRidingKeyboard.value = hasInput;
    alertTop.value = alert.y;
    alertBottom.value = alert.y + alert.height;
    windowHeight.value = window.height;
  }, [hasInput, alert.y, alert.height, window.height, isRidingKeyboard, alertTop, alertBottom, windowHeight]);
  // On a table the system counts the keyboard from the fold, above its real top: the scrim runs on under it instead.
  const isAboveFold = alert.y + alert.height < window.height;
  const isLayerFull = useSharedValue(isAboveFold);
  useEffect(() => {
    isLayerFull.value = isAboveFold;
  }, [isLayerFull, isAboveFold]);
  const layerStyle = useAnimatedStyle(() => ({
    bottom: isRidingKeyboard.value && !isLayerFull.value ? keyboardOverlap(-keyboardOffset.value, keyboardGap.value) : 0,
    opacity: layerOpacity.value,
  }));
  const regionStyle = useAnimatedStyle(() => ({
    height:
      Math.min(alertBottom.value, windowHeight.value - (isRidingKeyboard.value ? keyboardOverlap(-keyboardOffset.value, keyboardGap.value) : 0)) -
      alertTop.value,
  }));
  // Card scales from motion.scaleDialogFrom to 1 on a spring, giving the modal a confident pop on entrance.
  const scale = useSharedValue(isOpen ? 1 : motion.scaleDialogFrom);
  const cardOpacity = useSharedValue(isOpen ? 1 : 0);
  useEffect(() => {
    scale.value = withSpring(
      isOpen ? 1 : motion.scaleDialogFrom,
      surfaceSpring,
    );
    cardOpacity.value = withTiming(isOpen ? 1 : 0, {
      duration: baseAnimationDurationMs,
    });
  }, [isOpen, scale, cardOpacity]);
  // Drawn inline over a page, the dialog takes Android's back itself, or back would pop the page under it.
  useDismissable(isOpen, onCancel);
  const handleDone = (): void => {
    if (!isConfirmDisabled) onConfirm();
  };
  const cardAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: cardOpacity.value,
  }));
  if (!isOpen && !isMounted) return null;
  const cancelAction = (
    <AlertAction
      label={cancelLabel}
      onPress={onCancel}
      ink="default"
      isStacked={actionLayout === "stacked"}
    />
  );
  return (
    <Animated.View
      className="absolute left-0 right-0 top-0"
      style={[{ zIndex: zLayer.dialog }, layerStyle]}
      pointerEvents={isOpen ? "auto" : "none"}
      // On the card this only hid the scrim; the sheet behind stayed in the VoiceOver tree.
      accessibilityViewIsModal
      onAccessibilityEscape={onCancel}
      accessibilityLiveRegion="polite"
      testID={testID}
    >
      <Backdrop variant="alert" onPress={onCancel} accessibilityLabel="Dismiss dialog" />
      <Animated.View
        className="absolute items-center justify-center px-6"
        style={[{ left: alert.x, top: alert.y, width: alert.width }, regionStyle]}
        pointerEvents="box-none"
      >
        <Animated.View
          // §11 alert carries the Sheet's shadow ring; it sits on this unclipped wrapper (radius matched so the hairline hugs the card curve) because the inner `overflow: hidden` card would clip it.
          style={[
            {
              width: "100%",
              maxWidth: Math.min(
                Math.max(
                  alert.width * componentLayout.alertDialog.widthRatio,
                  componentLayout.alertDialog.widthMin,
                ),
                componentLayout.alertDialog.widthMax,
              ),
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
                <Text variant="headline" className="text-center" numberOfLines={titleLines}>
                  {title}
                </Text>
                {message !== undefined ? (
                  <Text variant="subhead" tone="muted" className="text-center">
                    {message}
                  </Text>
                ) : null}
              </View>
              {/* Outside the text block on purpose: Apple lines the field up with the action row. One line on the
                  tertiary fill, focused as the alert opens, with a clear button while it holds text, as drawn. */}
              {onChangeInput !== undefined ? (
                <AlertField
                  value={inputValue ?? ""}
                  onChangeText={onChangeInput}
                  {...(inputPlaceholder !== undefined ? { placeholder: inputPlaceholder } : {})}
                  {...(inputMaxLength !== undefined ? { maxLength: inputMaxLength } : {})}
                  {...(isSubmitOnDone ? { onDone: handleDone } : {})}
                />
              ) : null}
              <View
                className={actionLayout === "stacked" ? undefined : "flex-row"}
                style={{ gap: componentLayout.alertDialog.buttonGap }}
              >
                {actionLayout === "stacked" ? null : cancelAction}
                <AlertAction
                  label={confirmLabel}
                  onPress={onConfirm}
                  isDisabled={isConfirmDisabled}
                  isStacked={actionLayout === "stacked"}
                  ink={tone === "destructive" ? "destructive" : "onAccent"}
                />
                {actionLayout === "stacked" ? cancelAction : null}
              </View>
            </View>
          </View>
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}
