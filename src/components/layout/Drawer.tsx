// Side drawer: a panel slides in over the page from the leading edge, under a scrim. Deliberately NOT a Sheet — a Sheet
// is a Modal in its own window, and the panel must share the page's gesture and stay under its toasts.

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef } from "react";
import { BackHandler, View } from "react-native";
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
import { useTheme } from "@/lib/theme/ThemeContext";
import { decelerateEasing, sheetSpring } from "@/lib/design/motion";

// The drawer's pull, for a scroll view on the panel to run beside. Null outside a drawer, where there is nothing to pull.
const DrawerPullContext = createContext<PanGesture | null>(null);

// Wraps a scroll view on the panel. A native scroll claims every drag that starts on it, sideways too, and a parent pan
// it does not run beside fails, so without this the open panel could only be dragged shut from outside its list.
export function DrawerScroll({ children }: { children: React.ReactElement }): React.ReactElement {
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
  const { drawer } = componentLayout;
  // Reduce Motion: the panel crossfades in place instead of sliding (70-system behaviour spec).
  const isReduced = useReducedMotion();
  // 0 closed, 1 open: the panel and the scrim ride it, so a drag moves both. isOpen stays the one truth at rest.
  const progress = useSharedValue<number>(isOpen ? 1 : 0);
  const startProgress = useSharedValue<number>(0);

  // A release already started its own spring, so the state flip it causes must not restart the animation as a curve.
  // Kept as the target, not a flag: a release whose flip never came must not swallow the next flip's animation.
  const settlingTo = useRef<boolean | null>(null);
  // Tap path: a decelerating curve, and leaving is quicker than arriving. A finger release never lands here — it springs
  // from wherever the drag left off, because a gesture that ends in a fixed curve feels detached from the hand.
  useEffect(() => {
    const isGestureFlip = settlingTo.current === isOpen;
    settlingTo.current = null;
    if (isGestureFlip) return;
    progress.value = withTiming(isOpen ? 1 : 0, {
      duration: isOpen ? timingsNamed.drawerOpen : timingsNamed.drawerClose,
      easing: decelerateEasing,
      // The crossfade that stands in for the slide still runs; the default would jump straight to the end.
      reduceMotion: ReduceMotion.Never,
    });
  }, [isOpen, progress]);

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
    (landedOpen: boolean): void => {
      if (landedOpen === isOpenRef.current) return;
      settlingTo.current = null;
      progress.value = withTiming(isOpenRef.current ? 1 : 0, {
        duration: isOpenRef.current ? timingsNamed.drawerOpen : timingsNamed.drawerClose,
        easing: decelerateEasing,
        reduceMotion: ReduceMotion.Never,
      });
    },
    [progress],
  );

  const settle = useCallback(
    (shouldOpen: boolean): void => {
      // Only when the state actually flips; the effect still checks the target, should this read a stale isOpen.
      if (shouldOpen !== isOpen) settlingTo.current = shouldOpen;
      onOpenChange(shouldOpen);
    },
    [isOpen, onOpenChange],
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
      progress.value = withSpring(isFlung ? 1 : 0, sheetSpring, (isFinished) => {
        if (isFinished) runOnJS(resync)(isFlung);
      });
      runOnJS(settle)(isFlung);
    }), [isPinned, isOpen, drawer, progress, startProgress, panelWidth, settle, resync]);

  // The panel slides over the page, which stays where it is; the scrim and the panel ride the same progress, so a drag
  // can never move one without the other.
  const panelStyle = useAnimatedStyle(() =>
    isPinned
      ? { opacity: 1, transform: [{ translateX: 0 }] }
      : isReduced
      ? { opacity: progress.value, transform: [{ translateX: 0 }] }
      : { opacity: 1, transform: [{ translateX: (progress.value - 1) * panelWidth }] },
  );

  return (
    <DrawerPullContext.Provider value={pan}>
      <GestureDetector gesture={pan}>
        <View className="flex-1 bg-background">
          {children}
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
            className="bg-surface-raised"
            // Off-screen while closed, so a screen reader must not reach its rows.
            accessibilityElementsHidden={!isOpen}
            importantForAccessibility={isOpen ? "auto" : "no-hide-descendants"}
            // A faded-out panel still sits over the page, so it must not take the page's touches.
            pointerEvents={isReduced && !isOpen ? "none" : "auto"}
            style={[
              {
                position: "absolute",
                left: 0,
                top: 0,
                bottom: 0,
                width: panelWidth,
                borderTopRightRadius: isPinned ? 0 : drawer.panelRadius,
                borderBottomRightRadius: isPinned ? 0 : drawer.panelRadius,
                overflow: "hidden",
                zIndex: zLayer.drawer + 1,
                boxShadow: isPinned ? undefined : boxShadow.pageEdge[resolved],
                display: isPinned && !isOpen ? "none" : "flex",
              },
              panelStyle,
            ]}
          >
            {panel}
          </Animated.View>
        </View>
      </GestureDetector>
    </DrawerPullContext.Provider>
  );
}
