// Toast viewport — renders the top-most queued item from `useToastStore`. Mounted once in `_layout.tsx`. Full-width glass capsule: tone icon, title, optional body and a trailing action.

import AlertTriangle from "lucide-react-native/icons/triangle-alert";
import Check from "lucide-react-native/icons/check";
import Info from "lucide-react-native/icons/info";
import XCircle from "lucide-react-native/icons/circle-x";
import { type LucideIcon } from "lucide-react-native";
import React, { useCallback, useEffect, useState } from "react";
import { Text, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFadeProgress } from "@/lib/hooks/useFadeProgress";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { baseAnimationDurationMs } from "@/lib/design/motion";
import { componentLayout, iconSize, strokeWidth, zLayer } from "@/lib/design/tokens";
import { Button } from "@/components/ui/Button";
import { GlassOrb } from "@/components/ui/GlassOrb";
import { useToastStore, type ToastItem, type ToastTone } from "@/lib/stores/toast.store";
import { useUIStore } from "@/lib/stores/ui.store";

const T = componentLayout.toast;

export type {
  ToastItem,
  ToastOptions,
  ToastTone,
} from "@/lib/stores/toast.store";

const TONE_ICON: Record<ToastTone, LucideIcon> = {
  info: Info,
  success: Check,
  warning: AlertTriangle,
  error: XCircle,
};

export interface ToastCapsuleProps {
  tone: ToastTone;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}

// The capsule alone, so the catalog preview can lay every toast out at once.
export function ToastCapsule({
  tone,
  title,
  description,
  actionLabel,
  onAction,
}: ToastCapsuleProps): React.ReactElement {
  const colors = useThemeColors();
  const toneColor =
    tone === "success"
      ? colors.green
      : tone === "error"
        ? colors.destructive
        : tone === "warning"
          ? colors.orange
          : colors.blue;
  const ToneIcon = TONE_ICON[tone];
  return (
    <GlassOrb variant="regular" borderRadius={999} style={{ minHeight: T.minHeight }}>
      <View
        className="flex-row items-center"
        style={{
          minHeight: T.minHeight,
          gap: T.gap,
          paddingLeft: T.padLeft,
          paddingRight: T.padRight,
          paddingVertical: T.padRight,
        }}
      >
        <ToneIcon size={iconSize.md} color={toneColor} strokeWidth={strokeWidth.bold} />
        <View className="flex-1">
          <Text className="font-sans font-semibold text-subhead text-foreground" numberOfLines={1}>
            {title}
          </Text>
          {description !== undefined ? (
            <Text className="font-sans text-footnote text-label-secondary" numberOfLines={2}>
              {description}
            </Text>
          ) : null}
        </View>
        {actionLabel !== undefined ? (
          <Button variant="secondary" size="sm" onPress={onAction}>
            {actionLabel}
          </Button>
        ) : null}
      </View>
    </GlassOrb>
  );
}

export interface ToastViewportProps {
  // Hosted inside a Sheet's Modal: anchor just below the Dynamic Island (no FloatingHeader exists over a sheet);
  // the chat-tree viewport keeps its FloatingHeader anchor.
  isInSheet?: boolean;
}
// Renders only the top-most active toast, top-anchored (under the FloatingHeader in chat, below the safe area over a sheet).
export function ToastViewport({
  isInSheet = false,
}: ToastViewportProps): React.ReactElement | null {
  // Latest-wins: a new toast supersedes the visible one. `shown` lags `target` by one fade so a replacement reads as
  // a clean disappear → reappear, not a text morph in place.
  const dismiss = useToastStore((s) => s.dismiss);
  const target = useToastStore((s) => s.items[s.items.length - 1]);
  const isSheetOpen = useUIStore((s) => s.openSheetCount > 0);
  const isDrawerOpen = useUIStore((s) => s.chatHistoryOpen);
  const { width: windowWidth } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [shown, setShown] = useState<ToastItem | undefined>(target);
  const [isVisible, setIsVisible] = useState<boolean>(target !== undefined);
  const progress = useFadeProgress(isVisible);
  const drag = useSharedValue(0);
  const shownId = shown?.id;
  const dismissCurrent = useCallback((): void => {
    if (shownId !== undefined) dismiss(shownId);
  }, [dismiss, shownId]);
  // A new toast starts from rest, not from where the last one was flicked.
  useEffect(() => {
    drag.value = 0;
  }, [shownId, drag]);
  const animatedStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    // Slide down from above the resting position as progress climbs from 0 → 1; a swipe up adds to it.
    transform: [
      {
        translateY:
          -T.slideDistance + progress.value * T.slideDistance + drag.value,
      },
    ],
  }));
  const swipeUp = Gesture.Pan()
    .onUpdate((e) => {
      drag.value = Math.min(0, e.translationY);
    })
    .onEnd((e) => {
      if (e.translationY < -T.swipeDismissDistance) {
        runOnJS(dismissCurrent)();
        return;
      }
      drag.value = withTiming(0, { duration: baseAnimationDurationMs });
    });
  useEffect(() => {
    if (target?.id === shown?.id) return;
    // Nothing painted yet → bring the new toast straight in.
    if (shown === undefined) {
      setShown(target);
      setIsVisible(true);
      return;
    }
    // A different toast (or none) is current: fade the old out, then swap + fade the new in once the exit completes.
    setIsVisible(false);
    const t = setTimeout(() => {
      setShown(target);
      setIsVisible(target !== undefined);
    }, baseAnimationDurationMs);
    return (): void => clearTimeout(t);
  }, [target, shown]);
  if (!shown) {
    return null;
  }
  // A sheet Modal is up: only the sheet-hosted viewport (isInSheet) paints. The main-tree one would bleed through the scrim blur as a faded duplicate.
  if (!isInSheet && isSheetOpen) {
    return null;
  }
  // Chat: land below the FloatingHeader (safe-area + topGap + orb row + gap). Over a sheet there is no header,
  // so anchor just below the Dynamic Island instead.
  const toastTop = isInSheet
    ? insets.top + T.topOffset
    : insets.top +
      componentLayout.floatingHeader.topGap +
      componentLayout.floatingHeader.orbHeight +
      T.topOffset;
  const action = shown.action;
  const handleAction = (): void => {
    action?.onPress();
    dismiss(shown.id);
  };
  return (
    <GestureDetector gesture={swipeUp}>
    <Animated.View
      style={[
        {
          position: "absolute",
          left: T.insetX,
          // Inside the open drawer the capsule spans the drawer, 16pt in from its edges, not the page beside it.
          right: isDrawerOpen && !isInSheet
            ? windowWidth - Math.round(windowWidth * componentLayout.drawer.widthRatio) + T.insetX
            : T.insetX,
          top: toastTop,
          zIndex: zLayer.toast,
        },
        animatedStyle,
      ]}
    >
      <ToastCapsule
        tone={shown.tone}
        title={shown.title}
        {...(shown.description !== undefined ? { description: shown.description } : {})}
        {...(action !== undefined ? { actionLabel: action.label, onAction: handleAction } : {})}
      />
    </Animated.View>
    </GestureDetector>
  );
}
