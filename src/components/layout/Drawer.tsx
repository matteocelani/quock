// Side drawer: a panel slides in over the page from the leading edge, under a scrim. Deliberately NOT a Sheet — a Sheet
// is a Modal in its own window, and the panel must share the page's gesture and stay under its toasts.

import React, { useCallback, useEffect, useRef } from "react";
import { Pressable as RNPressable, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  clamp,
  ReduceMotion,
  type SharedValue,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { boxShadow, componentLayout, timingsNamed, zLayer } from "@/lib/design/tokens";
import { useDevice } from "@/lib/device/DeviceProvider";
import { useTheme, useThemeColors } from "@/lib/theme/ThemeContext";
import { decelerateEasing, sheetSpring } from "@/lib/design/motion";

export interface DrawerProps {
  // Owned by the caller so other surfaces can read the SAME value — the header's icon rides it and therefore follows a
  // drag, instead of running its own animation that only starts once the gesture is already over.
  progress: SharedValue<number>;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  panel: React.ReactNode;
  children: React.ReactNode;
}

// Whether the panel is on screen: a tiled sidebar always is (unless hidden), a drawer only while open.
const PanelShownContext = React.createContext<boolean>(false);

export function useIsDrawerPanelShown(): boolean {
  return React.useContext(PanelShownContext);
}

export function Drawer({
  progress,
  isOpen,
  onOpenChange,
  panel,
  children,
}: DrawerProps): React.ReactElement {
  const { sidebar } = useDevice();
  const { resolved } = useTheme();
  const colors = useThemeColors();
  const { drawer } = componentLayout;
  const panelWidth = sidebar.width;
  // Tiled beside the content (iPad landscape, the Duo's book), the panel neither slides nor answers the edge pull.
  const isTiled = sidebar.mode === "tiled" || sidebar.mode === "split";
  const isPanelShown = isTiled ? !sidebar.isHidden : isOpen;
  // Reduce Motion: the panel crossfades in place instead of sliding (70-system behaviour spec).
  const isReduced = useReducedMotion();
  const startProgress = useSharedValue<number>(0);
  // A closed drawer only answers a pull that STARTED at the left edge, otherwise every horizontal swipe in the chat
  // would drag the screen sideways.
  const isTracking = useSharedValue<boolean>(false);

  // A release already started its own spring, so the state flip it causes must not restart the animation as a curve.
  const isSettlingFromGesture = useRef<boolean>(false);
  // Tap path: a decelerating curve, and leaving is quicker than arriving. A finger release never lands here — it springs
  // from wherever the drag left off, because a gesture that ends in a fixed curve feels detached from the hand.
  useEffect(() => {
    if (isSettlingFromGesture.current) {
      isSettlingFromGesture.current = false;
      return;
    }
    progress.value = withTiming(isOpen ? 1 : 0, {
      duration: isOpen ? timingsNamed.drawerOpen : timingsNamed.drawerClose,
      easing: decelerateEasing,
      // The crossfade that stands in for the slide still runs; the default would jump straight to the end.
      reduceMotion: ReduceMotion.Never,
    });
  }, [isOpen, progress]);

  const settle = useCallback(
    (shouldOpen: boolean): void => {
      // Only when the state actually flips: otherwise the flag would survive and swallow the next tap's animation.
      if (shouldOpen !== isOpen) isSettlingFromGesture.current = true;
      onOpenChange(shouldOpen);
    },
    [isOpen, onOpenChange],
  );

  const pan = Gesture.Pan()
    .enabled(!isTiled)
    .activeOffsetX([-drawer.activateX, drawer.activateX])
    .failOffsetY([-drawer.failY, drawer.failY])
    .onBegin((e) => {
      // Edge-anchored on both sides: left edge pulls the page in, right edge pushes it back. Anywhere else belongs to
      // whatever is under the finger — a chat row's own swipe, a scroll — which a page-wide pan would steal.
      isTracking.value =
        progress.value > 0
          ? e.x >= panelWidth - drawer.edgeWidth
          : e.x <= drawer.edgeWidth;
      startProgress.value = progress.value;
    })
    .onUpdate((e) => {
      if (!isTracking.value) return;
      progress.value = clamp(
        startProgress.value + e.translationX / panelWidth,
        0,
        1,
      );
    })
    .onEnd((e) => {
      if (!isTracking.value) return;
      // Velocity wins over position: a short flick should open or close, the way a page turn does.
      const isFlung =
        Math.abs(e.velocityX) > drawer.flingVelocity
          ? e.velocityX > 0
          : progress.value > drawer.openThreshold;
      progress.value = withSpring(isFlung ? 1 : 0, sheetSpring);
      runOnJS(settle)(isFlung);
    });

  // The panel slides over the page, which stays where it is; the scrim and the panel ride the same progress, so a drag
  // can never move one without the other.
  const panelStyle = useAnimatedStyle(() =>
    isTiled
      ? { opacity: 1, transform: [{ translateX: 0 }] }
      : isReduced
      ? { opacity: progress.value, transform: [{ translateX: 0 }] }
      : { opacity: 1, transform: [{ translateX: (progress.value - 1) * panelWidth }] },
  );
  const scrimStyle = useAnimatedStyle(() => ({ opacity: progress.value }));

  return (
    <PanelShownContext.Provider value={isPanelShown}>
    <GestureDetector gesture={pan}>
      <View className="flex-1 bg-background">
        {/* Until AppShell gives the content one tree position in every mode, a tiled sidebar pushes it aside here. */}
        {isTiled ? <View className="flex-1" style={{ marginLeft: isPanelShown ? panelWidth : 0 }}>{children}</View> : children}
        {isTiled ? null : (
          <Animated.View
            pointerEvents={isOpen ? "auto" : "none"}
            style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrimSheet, zIndex: zLayer.drawer }, scrimStyle]}
          >
            <RNPressable
              style={StyleSheet.absoluteFill}
              onPress={() => onOpenChange(false)}
              accessibilityLabel="Close chats"
            />
          </Animated.View>
        )}
        <Animated.View
          className="bg-surface-raised"
          // Off-screen while closed, so a screen reader must not reach its rows.
          accessibilityElementsHidden={!isPanelShown}
          importantForAccessibility={isPanelShown ? "auto" : "no-hide-descendants"}
          // A faded-out panel still sits over the page, so it must not take the page's touches.
          pointerEvents={isReduced && !isPanelShown ? "none" : "auto"}
          style={[
            {
              position: "absolute",
              left: 0,
              top: 0,
              bottom: 0,
              width: panelWidth,
              borderTopRightRadius: isTiled ? 0 : drawer.panelRadius,
              borderBottomRightRadius: isTiled ? 0 : drawer.panelRadius,
              overflow: "hidden",
              zIndex: zLayer.drawer + 1,
              boxShadow: isTiled ? undefined : boxShadow.pageEdge[resolved],
              display: isTiled && !isPanelShown ? "none" : "flex",
            },
            panelStyle,
          ]}
        >
          {panel}
        </Animated.View>
      </View>
    </GestureDetector>
    </PanelShownContext.Provider>
  );
}
