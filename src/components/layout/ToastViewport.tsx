// Places the window's top-most toast, handed down by its caller: under the floating header in chat, under a card's title
// row or the safe area over a sheet, across the drawer while it is open. Mounted once by the window's OverlayHost, and once in each sheet or
// presented form sheet.

import React, { useCallback, useEffect, useState } from "react";
import { AccessibilityInfo, type AccessibilityActionEvent } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import type { ToastArea } from "@/components/layout/toastArea";
import { ToastCapsule } from "@/components/patterns/Toast";
import { useFadeProgress } from "@/lib/hooks/useFadeProgress";
import { useHaptics } from "@/lib/hooks/useHaptics";
import {
  baseAnimationDurationMs,
  glassPressSpring,
  springEasing,
} from "@/lib/design/motion";
import { componentLayout, zLayer } from "@/lib/design/tokens";
import { useDevice } from "@/lib/device/DeviceProvider";
import type { ToastItem } from "@/lib/types/toast";

const T = componentLayout.toast;

// The window's toasts as its app wiring reads them from the queue: the top-most one, and what a person can do to it.
export interface WindowToasts {
  current: ToastItem | undefined;
  onDismiss: (id: number) => void;
  // Stops its clock while VoiceOver reads a toast that offers an action.
  onHold: (id: number) => void;
}

export interface ToastViewportProps {
  toasts: WindowToasts;
  // Hosted over a sheet or a presented page, where no FloatingHeader is: anchor in `area`, or just below the Dynamic
  // Island. The chat-tree viewport keeps its FloatingHeader anchor.
  isInSheet?: boolean;
  // With isInSheet: the card or the bar the toast belongs to; without one it keeps to the window's column.
  area?: ToastArea | null;
  // A sheet Modal is up: only the sheet-hosted viewport paints, else this one bleeds through the scrim blur.
  isSheetOpen?: boolean;
  isDrawerOpen?: boolean;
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
  toasts,
  isInSheet = false,
  area = null,
  isSheetOpen = false,
  isDrawerOpen = false,
}: ToastViewportProps): React.ReactElement | null {
  // Latest-wins: a new toast supersedes the visible one. `shown` lags `target` by one fade so a replacement reads as
  // a clean disappear → reappear, not a text morph in place.
  const { current: target, onDismiss: dismiss, onHold: hold } = toasts;
  const haptics = useHaptics();
  // Reduce Motion: the capsule only fades, it does not grow.
  const isReducedMotion = useReducedMotion();
  const { window, regions, sidebar, metrics } = useDevice();
  const { toast } = regions;
  const [shown, setShown] = useState<ToastItem | undefined>(target);
  const [isVisible, setIsVisible] = useState<boolean>(target !== undefined);
  const progress = useFadeProgress(isVisible);
  // 0 folded into its place, 1 full size; the press spring overshoots 1, so the toast swells once as it lands.
  const arrive = useSharedValue(isVisible ? 1 : 0);
  // Reduce Motion is read once at launch, as the springs' own skip-to-the-end is.
  const arriveFrom = useSharedValue<number>(
    isReducedMotion ? 1 : T.arriveScale,
  );
  const drag = useSharedValue(0);
  const shownId = shown?.id;
  const dismissCurrent = useCallback((): void => {
    if (shownId !== undefined) dismiss(shownId);
  }, [dismiss, shownId]);
  useEffect(() => {
    arrive.value = isVisible
      ? withSpring(1, glassPressSpring)
      : withTiming(0, {
          duration: baseAnimationDurationMs,
          easing: springEasing,
        });
  }, [isVisible, arrive]);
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
    // It grows out of the place it rests in rather than sliding to it; a swipe up moves it.
    transform: [
      { translateY: drag.value },
      { scale: arriveFrom.value + (1 - arriveFrom.value) * arrive.value },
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
  // Chat: land below the FloatingHeader (safe-area + topGap + orb row + gap). A centred card says where; a sheet at the
  // foot has no header under the toast, so it anchors just below the Dynamic Island.
  const toastTop = isInSheet
    ? area?.top ?? toast.y + T.topOffset
    : toast.y +
      componentLayout.floatingHeader.topGap +
      componentLayout.floatingHeader.orbHeight +
      T.topOffset;
  // Inside an open drawer the capsule spans the drawer, not the page under it; a tiled sidebar leaves it on the column.
  const isOverDrawer = isDrawerOpen && !isInSheet && (sidebar.mode === "drawer" || sidebar.mode === "overlay");
  const areaWidth = area === null ? 0 : Math.min(metrics.toastMax ?? area.width, area.width - T.insetX * 2);
  const place =
    area === null ? toast : { x: area.x + Math.round((area.width - areaWidth) / 2), width: areaWidth };
  const left = isOverDrawer ? T.insetX : place.x;
  const right = isOverDrawer ? window.width - sidebar.width + T.insetX : window.width - place.x - place.width;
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
            left,
            right,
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
