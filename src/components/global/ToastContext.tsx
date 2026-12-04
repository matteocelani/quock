// Toast viewport — renders the top-most queued item from `useToastStore`. Mounted once in `_layout.tsx`. Full-width glass capsule: tone icon, title, optional body and a trailing action.

import AlertTriangle from "lucide-react-native/icons/triangle-alert";
import BellRing from "lucide-react-native/icons/bell-ring";
import CircleCheck from "lucide-react-native/icons/circle-check";
import Info from "lucide-react-native/icons/info";
import XCircle from "lucide-react-native/icons/circle-x";
import { type LucideIcon } from "lucide-react-native";
import React, { useCallback, useEffect, useState } from "react";
import { AccessibilityInfo, Text, View, useWindowDimensions, type AccessibilityActionEvent } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFadeProgress } from "@/lib/hooks/useFadeProgress";
import { useHaptics } from "@/lib/hooks/useHaptics";
import { useIsLargeText } from "@/lib/hooks/useIsLargeText";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { baseAnimationDurationMs } from "@/lib/design/motion";
import { componentLayout, strokeWidth, zLayer } from "@/lib/design/tokens";
import { Button } from "@/components/ui/Button";
import { GlassOrb } from "@/components/ui/GlassOrb";
import { useToastStore, type ToastGlyph, type ToastItem, type ToastTone } from "@/lib/stores/toast.store";
import { useUIStore } from "@/lib/stores/ui.store";

const T = componentLayout.toast;

export type {
  ToastItem,
  ToastOptions,
  ToastTone,
} from "@/lib/stores/toast.store";

const TONE_ICON: Record<ToastTone, LucideIcon> = {
  info: Info,
  success: CircleCheck,
  warning: AlertTriangle,
  error: XCircle,
};

const GLYPH_ICON: Record<ToastGlyph, LucideIcon> = {
  bellRing: BellRing,
};

export interface ToastCapsuleProps {
  tone: ToastTone;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: ToastGlyph;
}

// The capsule alone, so the catalog preview can lay every toast out at once. At accessibility sizes it stacks: icon and
// title, then the body, then the action as a full-width button.
// design: 00-components.html#Components · Toasts and notices
export function ToastCapsule({
  tone,
  title,
  description,
  actionLabel,
  onAction,
  icon,
}: ToastCapsuleProps): React.ReactElement {
  const colors = useThemeColors();
  const isStacked = useIsLargeText();
  const toneColor =
    tone === "success"
      ? colors.green
      : tone === "error"
        ? colors.destructive
        : tone === "warning"
          ? colors.orange
          : colors.blue;
  const ToneIcon = icon !== undefined ? GLYPH_ICON[icon] : TONE_ICON[tone];
  const hasAction = actionLabel !== undefined;
  if (isStacked) {
    const S = T.stacked;
    return (
      <GlassOrb variant="regular" borderRadius={S.radius}>
        <View style={{ gap: S.gap, paddingTop: S.padTop, paddingRight: S.padRight, paddingBottom: S.padBottom, paddingLeft: S.padLeft }}>
          <View className="flex-row items-start" style={{ gap: S.headGap }}>
            <View style={{ paddingTop: S.iconTop }}>
              <ToneIcon size={S.iconSize} color={toneColor} strokeWidth={strokeWidth.heavy} />
            </View>
            <Text className="flex-1 font-sans font-semibold text-subhead text-foreground">{title}</Text>
          </View>
          {description !== undefined ? (
            <Text className="font-sans text-footnote text-label-secondary">{description}</Text>
          ) : null}
          {hasAction ? (
            <Button variant="secondary" size="lg" isFullWidth onPress={onAction}>
              {actionLabel}
            </Button>
          ) : null}
        </View>
      </GlassOrb>
    );
  }
  const padY = description !== undefined ? T.padY : T.padRight;
  return (
    <GlassOrb variant="regular" borderRadius={999} style={{ minHeight: T.minHeight }}>
      <View
        className="flex-row items-center"
        style={{
          minHeight: T.minHeight,
          gap: T.gap,
          paddingLeft: T.padLeft,
          paddingRight: hasAction ? T.padRight : T.padRightBare,
          paddingVertical: padY,
        }}
      >
        <ToneIcon size={T.iconSize} color={toneColor} strokeWidth={strokeWidth.heavy} />
        <View className="flex-1" style={{ gap: T.textGap }}>
          <Text className="font-sans font-semibold text-subhead text-foreground">{title}</Text>
          {description !== undefined ? (
            <Text className="font-sans text-footnote text-label-secondary" numberOfLines={2}>
              {description}
            </Text>
          ) : null}
        </View>
        {hasAction ? (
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
// design: 60-overlays.html#Overlays · toast info
// design: 60-overlays.html#Overlays · toast warning
// design: 60-overlays.html#Overlays · toast error
// design: 65-toasts.html#Toasts · session expired
// design: 65-toasts.html#Toasts · couldn't send
// design: 65-toasts.html#Toasts · chat deleted with undo
// design: 65-toasts.html#Toasts · couldn't send · AX3
// Renders only the top-most active toast, top-anchored (under the FloatingHeader in chat, below the safe area over a sheet).
export function ToastViewport({
  isInSheet = false,
}: ToastViewportProps): React.ReactElement | null {
  // Latest-wins: a new toast supersedes the visible one. `shown` lags `target` by one fade so a replacement reads as
  // a clean disappear → reappear, not a text morph in place.
  const dismiss = useToastStore((s) => s.dismiss);
  const hold = useToastStore((s) => s.hold);
  const haptics = useHaptics();
  // Reduce Motion: the capsule only fades, it does not slide.
  const isReducedMotion = useReducedMotion();
  const slideDistance = isReducedMotion ? 0 : T.slideDistance;
  const target = useToastStore((s) => s.items[s.items.length - 1]);
  const isSheetOpen = useUIStore((s) => s.openSheetCount > 0);
  const isDrawerOpen = useUIStore((s) => s.chatHistoryOpen);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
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
  // As each toast lands: its haptic, and VoiceOver reads it without moving focus. With VoiceOver on, a toast that
  // offers an action stays until it is used, dismissed or replaced. Only the root viewport does it, never a sheet's twin.
  const landed = isInSheet ? undefined : target;
  useEffect(() => {
    if (landed === undefined) return;
    if (landed.haptic === "error") haptics.error();
    else if (landed.haptic === "warning") haptics.warning();
    const spoken = [landed.title, landed.description, landed.action?.label].filter((part) => part !== undefined);
    AccessibilityInfo.announceForAccessibility(spoken.join(". "));
    if (landed.action === undefined) return;
    AccessibilityInfo.isScreenReaderEnabled()
      .then((isOn) => {
        if (isOn) hold(landed.id);
      })
      .catch((err: unknown) => {
        console.warn("ToastViewport: screen reader check failed", err);
      });
  }, [landed, haptics, hold]);
  const animatedStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    // Slide down from above the resting position as progress climbs from 0 → 1; a swipe up adds to it.
    transform: [
      {
        translateY:
          -slideDistance + progress.value * slideDistance + drag.value,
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
  // Inside the open drawer the capsule spans the drawer, not the page it slid aside.
  const rightInset =
    isDrawerOpen && !isInSheet
      ? width - Math.round(width * componentLayout.drawer.widthRatio) + T.insetX
      : T.insetX;
  const action = shown.action;
  const handleAction = (): void => {
    action?.onPress();
    dismiss(shown.id);
  };
  // One element for VoiceOver: it reads title and body, activating runs the action, the escape gesture dismisses.
  const handleAccessibilityAction = (event: AccessibilityActionEvent): void => {
    if (event.nativeEvent.actionName === "activate" && action !== undefined) handleAction();
    if (event.nativeEvent.actionName === "escape") dismiss(shown.id);
  };
  const a11yLabel = shown.description !== undefined ? `${shown.title} ${shown.description}` : shown.title;
  return (
    <GestureDetector gesture={swipeUp}>
      <Animated.View
        accessible
        accessibilityLabel={a11yLabel}
        {...(action !== undefined ? { accessibilityHint: action.label } : {})}
        accessibilityActions={
          action !== undefined ? [{ name: "activate", label: action.label }, { name: "escape" }] : [{ name: "escape" }]
        }
        onAccessibilityAction={handleAccessibilityAction}
        style={[
          {
            position: "absolute",
            left: T.insetX,
            right: rightInset,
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
          {...(shown.icon !== undefined ? { icon: shown.icon } : {})}
        />
      </Animated.View>
    </GestureDetector>
  );
}
