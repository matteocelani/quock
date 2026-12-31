// Side drawer: a panel slides in over the page from the leading edge, under a scrim. Deliberately NOT a Sheet — a Sheet
// is a Modal in its own window, and the panel must share the page's gesture and stay under its toasts.

import clsx from "clsx";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef } from "react";
import { BackHandler, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector, type PanGesture } from "react-native-gesture-handler";
import Animated, {
  clamp,
  ReduceMotion,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { Backdrop } from "@/components/ui/Backdrop";
import { boxShadow, componentLayout, timingsNamed, zLayer } from "@/lib/design/tokens";
import { useTheme, useThemeColors } from "@/lib/theme/ThemeContext";
import { decelerateEasing, sheetSpring } from "@/lib/design/motion";

// The drawer's pull, for a scroll view on the panel to run beside. Null outside a drawer, where there is nothing to pull.
const DrawerPullContext = createContext<PanGesture | null>(null);

// Wraps a scroll view on the panel. A native scroll claims every drag that starts on it, sideways too, and a parent pan
// it does not run beside fails, so without this the open panel could only be dragged shut from outside its list.
export interface DrawerScrollProps {
  children: React.ReactElement;
}

export function DrawerScroll({ children }: DrawerScrollProps): React.ReactElement {
  const pull = useContext(DrawerPullContext);
  const scroll = useMemo(
    () => (pull === null ? null : Gesture.Native().simultaneousWithExternalGesture(pull)),
    [pull],
  );
  return scroll === null ? children : <GestureDetector gesture={scroll}>{children}</GestureDetector>;
}

export interface DrawerProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  width: number;
  // Beside the content: no slide, scrim, corners or edge pull, and isOpen only shows or hides the panel.
  isPinned?: boolean;
  panel: React.ReactNode;
  children: React.ReactNode;
}

export function Drawer({
  isOpen,
  onOpenChange,
  width: panelWidth,
  isPinned = false,
  panel,
  children,
}: DrawerProps): React.ReactElement {
  const { resolved } = useTheme();
  const colors = useThemeColors();
  const { drawer } = componentLayout;
  // Reduce Motion: the panel crossfades in place instead of sliding (70-system behaviour spec).
  const isReduced = useReducedMotion();
  // 0 closed, 1 open: the panel and the scrim ride it, so a drag moves both. isOpen stays the one truth at rest.
  const progress = useSharedValue<number>(isOpen ? 1 : 0);
  const startProgress = useSharedValue<number>(0);

  // Every animation records its target, so a state flip caused by a release does not restart its spring as a curve.
  // The release notifies state first because a spring already at its target can finish synchronously.
  const isTargetOpen = useSharedValue<boolean | null>(isOpen);
  // Tap path: a decelerating curve, and leaving is quicker than arriving. A finger release never lands here — it springs
  // from wherever the drag left off, because a gesture that ends in a fixed curve feels detached from the hand.
  useEffect(() => {
    if (isTargetOpen.value === isOpen) return;
    isTargetOpen.value = isOpen;
    progress.value = withTiming(isOpen ? 1 : 0, {
      duration: isOpen ? timingsNamed.drawerOpen : timingsNamed.drawerClose,
      easing: decelerateEasing,
      // The crossfade that stands in for the slide still runs; the default would jump straight to the end.
      reduceMotion: ReduceMotion.Never,
    });
  }, [isOpen, progress, isTargetOpen]);

  // Not a Modal, so nothing else takes Android's back: an open drawer closes on it, as MenuLayer's inline layer does.
  useEffect(() => {
    if (!isOpen || isPinned) return;
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      (): boolean => {
        onOpenChange(false);
        return true;
      },
    );
    return () => {
      subscription.remove();
    };
  }, [isOpen, isPinned, onOpenChange]);

  // The state as last rendered, read when a release's spring lands, after this render's closures may have gone stale.
  const isOpenRef = useRef<boolean>(isOpen);
  isOpenRef.current = isOpen;
  // A spring that landed on a state the drawer is no longer in goes back to the state: the panel never stays drawn open
  // while isOpen is false, where the scrim and the pull no longer answer.
  const resync = useCallback(
    (isLandedOpen: boolean): void => {
      if (
        isTargetOpen.value !== isLandedOpen ||
        isLandedOpen === isOpenRef.current
      )
        return;
      isTargetOpen.value = isOpenRef.current;
      progress.value = withTiming(isOpenRef.current ? 1 : 0, {
        duration: isOpenRef.current
          ? timingsNamed.drawerOpen
          : timingsNamed.drawerClose,
        easing: decelerateEasing,
        reduceMotion: ReduceMotion.Never,
      });
    },
    [progress, isTargetOpen],
  );

  // Memoized so the scroll views that run beside it only re-render when it really changes.
  const pan = useMemo(() => Gesture.Pan()
    .enabled(!isPinned)
    // Open, only a pull toward the leading edge closes; closed, only a pull away from it opens. A row's own swipe
    // activates sooner and wins on the row (Delete stays reachable), and a vertical scroll fails the pull first.
    .activeOffsetX(isOpen ? -drawer.activateX : drawer.activateX)
    .failOffsetY([-drawer.failY, drawer.failY])
    .onTouchesDown((e, manager) => {
      // A closed drawer only answers a pull that starts at the leading edge, or every horizontal swipe in the chat would
      // drag the screen sideways; an open one is dragged shut from anywhere on the panel or the scrim.
      const touch = e.changedTouches[0];
      if (
        progress.value === 0 &&
        (touch === undefined || touch.x > drawer.edgeWidth)
      )
        manager.fail();
    })
    .onBegin(() => {
      isTargetOpen.value = null;
      startProgress.value = progress.value;
    })
    .onUpdate((e) => {
      progress.value = clamp(
        startProgress.value + e.translationX / panelWidth,
        0,
        1,
      );
    })
    .onEnd((e) => {
      // Velocity wins over position: a short flick should open or close, the way a page turn does.
      const isFlung =
        Math.abs(e.velocityX) > drawer.flingVelocity
          ? e.velocityX > 0
          : progress.value > drawer.openThreshold;
      isTargetOpen.value = isFlung;
      runOnJS(onOpenChange)(isFlung);
      progress.value = withSpring(isFlung ? 1 : 0, sheetSpring, (isFinished) => {
        if (isFinished) runOnJS(resync)(isFlung);
      });
    }),
    [
      isPinned,
      isOpen,
      drawer,
      progress,
      startProgress,
      panelWidth,
      onOpenChange,
      resync,
      isTargetOpen,
    ],
  );

  const isPinnedShared = useSharedValue<boolean>(isPinned);
  const isReducedShared = useSharedValue<boolean>(isReduced);
  useEffect(() => {
    isPinnedShared.value = isPinned;
    isReducedShared.value = isReduced;
  }, [isPinned, isReduced, isPinnedShared, isReducedShared]);

  // The panel slides over the page, which stays where it is; the scrim and the panel ride the same progress, so a drag
  // can never move one without the other.
  const panelStyle = useAnimatedStyle(() =>
    isPinnedShared.value
      ? { opacity: 1, transform: [{ translateX: 0 }] }
      : isReducedShared.value
      ? { opacity: progress.value, transform: [{ translateX: 0 }] }
      : { opacity: 1, transform: [{ translateX: (progress.value - 1) * panelWidth }] },
  );

  return (
    <DrawerPullContext.Provider value={pan}>
      <GestureDetector gesture={pan}>
        <View className="flex-1 bg-background">
          {/* Under an open drawer a screen reader skips the page; the scrim, which closes the drawer, stays in reach. */}
          <View
            className="flex-1"
            // Flattened, it would take the page out of the window and back at each open, and the glass would blink.
            collapsable={false}
            accessibilityElementsHidden={isOpen && !isPinned}
            importantForAccessibility={isOpen && !isPinned ? "no-hide-descendants" : "auto"}
          >
            {children}
          </View>
          {isPinned ? null : (
            <Backdrop
              progress={progress}
              isInteractive={isOpen}
              zIndex={zLayer.drawer}
              onPress={() => onOpenChange(false)}
              accessibilityLabel="Close chats"
            />
          )}
          <Animated.View
            className={clsx(
              "absolute inset-y-0 left-0 overflow-hidden bg-surface-raised",
              isPinned && !isOpen && "hidden",
            )}
            // Off-screen while closed, so a screen reader must not reach its rows.
            accessibilityElementsHidden={!isOpen}
            importantForAccessibility={isOpen ? "auto" : "no-hide-descendants"}
            {...(isPinned ? {} : { onAccessibilityEscape: (): void => onOpenChange(false) })}
            // A faded-out panel still sits over the page, so it must not take the page's touches.
            pointerEvents={isReduced && !isOpen ? "none" : "auto"}
            style={[
              {
                width: panelWidth,
                borderTopRightRadius: isPinned ? 0 : drawer.panelRadius,
                borderBottomRightRadius: isPinned ? 0 : drawer.panelRadius,
                zIndex: zLayer.drawerPanel,
                boxShadow: isPinned ? undefined : boxShadow.pageEdge[resolved],
                borderRightWidth: isPinned ? StyleSheet.hairlineWidth : 0,
                borderRightColor: colors.separator,
              },
              panelStyle,
            ]}
          >
            {/* Pinning drops the shadow, and React Native then moves the children it holds beside its border layers, where a
                later insert lands at the wrong index and crashes: content in a view of its own stays put. */}
            <View className="flex-1" collapsable={false}>
              {panel}
            </View>
          </Animated.View>
        </View>
      </GestureDetector>
    </DrawerPullContext.Provider>
  );
}
