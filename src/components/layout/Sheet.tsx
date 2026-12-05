// Bottom sheet via Reanimated 4 + Gesture.Pan grabber. iOS 27 floating card: 6pt insets off the bare display edge (the card extends under the home indicator; content pads for it internally), 34/58 capsule corners, glass shadow ring, `scrimSheet` dim scrim.

import { BlurView } from "expo-blur";
import React, { useCallback, useEffect } from "react";
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
  type PanGesture,
} from "react-native-gesture-handler";
import Animated, {
  ReduceMotion,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
  Easing,
} from "react-native-reanimated";
import { useKeyboardState } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme, useThemeColors } from "@/lib/theme/ThemeContext";
import { sheetSpring } from "@/lib/design/motion";
import { boxShadow, sheetPrimitive, timingsNamed } from "@/lib/design/tokens";

import { ToastViewport } from "@/components/layout/ToastViewport";
import { useOverlayStore } from "@/lib/stores/overlay.store";

export interface SheetProps {
  visible: boolean;
  onClose: () => void;
  // Detents as a share of the display ("50%", 90): the sheet opens at the first and the grabber drags between them.
  snapPoints: (string | number)[];
  children: React.ReactNode;
  enableDynamicSizing?: boolean;
  /** Horizontal padding inside the scrollable content area. Default 0 so list rows go edge-to-edge. */
  contentPaddingHorizontal?: number;
  /** Nodes rendered inside the sheet's Modal but OUTSIDE the card — useful for dialogs that need to center against the full display, not against a 75%-height card. */
  overlays?: React.ReactNode;
  className?: string;
  testID?: string;
  /** The grabber says the sheet can be resized, so a one-detent sheet has none; its `<SheetHeader>` carries the drag. */
  hasGrabber?: boolean;
  /** False lets the content run under the home indicator; the sheet then pads its own scroll for it. */
  padsBottomInset?: boolean;
  /** False keeps the page behind sharp under the scrim, as the model sheet's frames draw it. */
  isScrimBlurred?: boolean;
  /** "detents" sizes the card by `snapPoints`. "floating" is a small fixed card sized by its content, every corner at the
   * top radius, riding just above the keyboard (Edit Fact). "bare" draws no card: the children are the cards (an action sheet). */
  layout?: "detents" | "floating" | "bare";
}

// The pan that drags the sheet down, handed to a head drawn without a grabber.
const SheetPanContext = React.createContext<PanGesture | null>(null);

export function SheetDragZone({ children }: { children: React.ReactNode }): React.ReactElement {
  const pan = React.useContext(SheetPanContext);
  if (!pan) return <>{children}</>;
  return (
    <GestureDetector gesture={pan}>
      <View>{children}</View>
    </GestureDetector>
  );
}

// Capsule-continuous corners — looser at the bottom so the card hugs the display curve. Shared by the ring wrapper, the clipped body, and the specular overlay so all three hug the same curve.
const cardRadii = {
  borderTopLeftRadius: sheetPrimitive.cornerRadiusTop,
  borderTopRightRadius: sheetPrimitive.cornerRadiusTop,
  borderBottomLeftRadius: sheetPrimitive.cornerRadiusBottom,
  borderBottomRightRadius: sheetPrimitive.cornerRadiusBottom,
} as const;

// A floating card clears the display's corners, so it rounds evenly at the top radius.
const floatingRadii = { borderRadius: sheetPrimitive.cornerRadiusTop } as const;

const FALLBACK_DETENT = 60;
function resolvePercent(snap: string | number): number {
  if (typeof snap === "number") return snap;
  // A plain pixel string falls back to 60% so the percent-based layout still composes with safe-areas.
  return snap.endsWith("%") ? parseFloat(snap) : FALLBACK_DETENT;
}

// design: 00-components.html#Components · Sheets and alerts
export function Sheet({
  visible,
  onClose,
  snapPoints,
  children,
  contentPaddingHorizontal = 0,
  overlays,
  className,
  testID,
  hasGrabber = false,
  padsBottomInset = true,
  isScrimBlurred = true,
  layout = "detents",
}: SheetProps): React.ReactElement {
  const { resolved } = useTheme();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  // `translateY` is the rest offset (0=open, offscreen=closed); `dragY` is the live finger offset added during a pan.
  const translateY = useSharedValue<number>(sheetPrimitive.offscreenTranslateY);
  const scrimOpacity = useSharedValue<number>(0);
  // Reduce Motion: the card fades in place instead of sliding (70-system behaviour spec).
  const isReduced = useReducedMotion();
  const cardOpacity = useSharedValue<number>(1);
  const dragY = useSharedValue<number>(0);
  // Keep the Modal mounted through the slide-down so children don't flicker out before the animation ends.
  const [mounted, setMounted] = React.useState(visible);
  const { height: windowHeight } = useWindowDimensions();
  // Each detent is a card height; a drag resizes the card between them, and past the lowest one it slides away.
  const detents = (snapPoints.length > 0 ? snapPoints.map(resolvePercent) : [FALLBACK_DETENT]).map((p) => (p / 100) * windowHeight);
  const tallest = Math.max(...detents);
  const lowest = Math.min(...detents);
  const cardHeight = useSharedValue<number>(detents[0]);
  // The height a drag started from; 0 between drags.
  const startHeight = useSharedValue<number>(0);
  // JS bridge for the worklet — Reanimated callbacks can't call React setters directly.
  const setMountedFromWorklet = useCallback((next: boolean): void => {
    setMounted(next);
  }, []);
  useEffect(() => {
    if (visible) {
      setMounted(true);
      // Reset live drag so the open animation always starts from the true offscreen position, at the first detent.
      dragY.value = 0;
      cardHeight.value = detents[0];
      if (isReduced) {
        translateY.value = 0;
        cardOpacity.value = 0;
        cardOpacity.value = withTiming(1, { duration: timingsNamed.sheetSlide, reduceMotion: ReduceMotion.Never });
        scrimOpacity.value = withTiming(1, { duration: timingsNamed.sheetSlide, reduceMotion: ReduceMotion.Never });
        return;
      }
      cardOpacity.value = 1;
      translateY.value = withTiming(0, {
        duration: timingsNamed.sheetSlide,
        easing: Easing.out(Easing.cubic),
      });
      scrimOpacity.value = withTiming(1, {
        duration: timingsNamed.sheetSlide,
      });
    } else if (isReduced) {
      scrimOpacity.value = withTiming(0, { duration: timingsNamed.sheetSlide, reduceMotion: ReduceMotion.Never });
      cardOpacity.value = withTiming(
        0,
        { duration: timingsNamed.sheetSlide, reduceMotion: ReduceMotion.Never },
        (finished) => {
          "worklet";
          if (finished) runOnJS(setMountedFromWorklet)(false);
        },
      );
    } else {
      translateY.value = withTiming(
        sheetPrimitive.offscreenTranslateY,
        {
          duration: timingsNamed.sheetSlide,
          easing: Easing.in(Easing.cubic),
        },
        (finished) => {
          "worklet";
          if (finished) runOnJS(setMountedFromWorklet)(false);
        },
      );
      scrimOpacity.value = withTiming(0, {
        duration: timingsNamed.sheetSlide,
      });
    }
    // Detents are read when the sheet opens; a rotation while open keeps the one the sheet sits at.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, translateY, scrimOpacity, dragY, setMountedFromWorklet]);
  const pushSheet = useOverlayStore((s) => s.pushSheet);
  const popSheet = useOverlayStore((s) => s.popSheet);
  // While this sheet's Modal is mounted, suppress the main-tree toast viewport so only the sheet-hosted one paints —
  // otherwise the main-tree toast bleeds through the scrim blur as a faded duplicate beneath this sheet.
  useEffect(() => {
    if (!mounted) return;
    pushSheet();
    return (): void => popSheet();
  }, [mounted, pushSheet, popSheet]);
  // `activeOffsetY: [10, 9999]` — pan only claims the gesture after ~10pt down, so taps on the title still fire.
  const panGesture = Gesture.Pan()
    .activeOffsetY([10, 9999])
    .onUpdate((e) => {
      "worklet";
      if (startHeight.value === 0) startHeight.value = cardHeight.value;
      const wanted = startHeight.value - e.translationY;
      if (wanted > tallest) {
        // Rubber-band past the tallest detent, so the user feels resistance instead of pulling the card off its edge.
        cardHeight.value = tallest + (wanted - tallest) * sheetPrimitive.upwardRubberBandFactor;
        dragY.value = 0;
      } else if (wanted < lowest) {
        cardHeight.value = lowest;
        dragY.value = lowest - wanted;
      } else {
        cardHeight.value = wanted;
        dragY.value = 0;
      }
    })
    .onEnd((e) => {
      "worklet";
      const wasAtLowest = startHeight.value <= lowest;
      startHeight.value = 0;
      const isFling = e.velocityY > sheetPrimitive.dismissVelocityThreshold;
      // Pulled past the lowest detent by the dismiss distance, or flung down from it, the sheet closes.
      if (dragY.value > sheetPrimitive.dismissDistanceThreshold || (isFling && wasAtLowest)) {
        // The useEffect drives the timing-to-offscreen; `dragY` stays put so the slide continues from the finger.
        runOnJS(onClose)();
        return;
      }
      // Otherwise it settles on the detent nearest where the throw would carry it.
      const projected = cardHeight.value - dragY.value - e.velocityY * sheetPrimitive.detentProjection;
      let target = detents[0];
      for (const height of detents) {
        if (Math.abs(height - projected) < Math.abs(target - projected)) target = height;
      }
      cardHeight.value = withSpring(target, sheetSpring);
      dragY.value = withSpring(0, sheetSpring);
    });
  const isDetents = layout === "detents";
  const isFloating = layout === "floating";
  const keyboardHeight = useKeyboardState((st) => (isFloating ? st.height : 0));
  const slideStyle = useAnimatedStyle(() => {
    const transform = [{ translateY: translateY.value + dragY.value }];
    return isDetents
      ? { height: cardHeight.value, opacity: cardOpacity.value, transform }
      : { opacity: cardOpacity.value, transform };
  });
  const scrimStyle = useAnimatedStyle(() => ({
    opacity: scrimOpacity.value,
  }));

  const handleBackdropPress = useCallback(() => {
    onClose();
  }, [onClose]);
  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
      testID={testID}
    >
      {/* GestureHandlerRootView inside the Modal — iOS renders the Modal in a separate window where the app-level gesture root doesn't reach, so every gesture handler inside the sheet needs this root. */}
      <GestureHandlerRootView style={StyleSheet.absoluteFill}>
        <Animated.View
          className="absolute inset-0"
          style={[{ backgroundColor: colors.scrimSheet }, scrimStyle]}
        >
          {/* Faint blur turns the dimmed background into bokeh rather than a flat wash. iOS only — Android's BlurView fallback is too uneven. */}
          {Platform.OS === "ios" && isScrimBlurred ? (
            <BlurView
              tint={resolved === "dark" ? "dark" : "light"}
              intensity={sheetPrimitive.scrimBlurIntensity}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
          ) : null}
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={handleBackdropPress}
            accessibilityLabel="Dismiss sheet"
          />
        </Animated.View>
        {layout === "bare" ? (
          <Animated.View
            className={className}
            style={[{ position: "absolute", left: 0, right: 0, bottom: 0 }, slideStyle]}
            pointerEvents="box-none"
          >
            {children}
          </Animated.View>
        ) : (
          <Animated.View
            className={className}
            // Glass ring stays on this unclipped wrapper — Fabric drops outset box shadows under overflow:hidden.
            style={[
              {
                position: "absolute",
                left: sheetPrimitive.insetMargin,
                right: sheetPrimitive.insetMargin,
                // 6pt off the bare display edge — the 58pt bottom radii exist to hug the device corner curve.
                bottom: isFloating
                  ? Math.max(keyboardHeight, insets.bottom) + sheetPrimitive.insetMargin
                  : sheetPrimitive.insetMargin,
                boxShadow: boxShadow.sheet[resolved],
                ...(isFloating ? floatingRadii : cardRadii),
              },
              slideStyle,
            ]}
          >
            <View
              className={isDetents ? "flex-1 bg-surface-raised" : "bg-surface-raised"}
              // Card extends under the home indicator, so the content pads for it internally.
              style={{
                ...(isFloating ? floatingRadii : cardRadii),
                overflow: "hidden",
                paddingBottom: padsBottomInset && !isFloating ? insets.bottom : 0,
              }}
            >
              {/* Grabber zone — owns the pan gesture. The title row is <SheetHeader>, rendered by each sheet as content. */}
              {hasGrabber ? (
                <GestureDetector gesture={panGesture}>
                  <View>
                    <View
                      className="items-center"
                      style={{ paddingTop: sheetPrimitive.grabberTopOffset, paddingBottom: sheetPrimitive.grabberGap }}
                    >
                      {/* Kit grabber is fills/vibrant #CCCCCC; separator-opaque (#C6C6C8 light, #38383A dark — §20) is visually equivalent on both themes, so no extra color token. */}
                      <View
                        className="rounded-full bg-separator-opaque"
                        style={{
                          width: sheetPrimitive.grabberWidth,
                          height: sheetPrimitive.grabberHeight,
                        }}
                      />
                    </View>
                  </View>
                </GestureDetector>
              ) : null}
              <View
                className={isDetents ? "flex-1" : undefined}
                style={{ paddingHorizontal: contentPaddingHorizontal, paddingTop: hasGrabber ? 0 : sheetPrimitive.headTop }}
              >
                <SheetPanContext.Provider value={hasGrabber ? null : panGesture}>{children}</SheetPanContext.Provider>
              </View>
            </View>
          </Animated.View>
        )}
        {/* Overlays — modals/dialogs that should center against the full display, not against the sheet card. Rendered AFTER the card so they paint above it within the same Modal layer. */}
        {overlays}
        {/* The main-tree toast viewport sits behind this Modal, so host one here too — alerts (e.g. "cleared") must surface above the open sheet, not vanish under it. Anchored below the Dynamic Island (no header over a sheet). */}
        <ToastViewport isInSheet />
      </GestureHandlerRootView>
    </Modal>
  );
}
