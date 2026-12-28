// Bottom sheet via Reanimated 4 + Gesture.Pan grabber. iOS 27 floating card: 6pt insets off the bare display edge (the card extends under the home indicator; content pads for it internally), 34/58 capsule corners, glass shadow ring, `scrimSheet` dim scrim.

import clsx from "clsx";
import { BlurView } from "expo-blur";
import React, { useCallback, useEffect } from "react";
import { Keyboard, Platform, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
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
import { Presenter } from "@/components/layout/Presenter";
import { usePresentation } from "@/components/layout/presentation";
import { SheetPanContext } from "@/components/layout/SheetDragZone";
import { pickerSnapPoint, sheetGeometry } from "@/components/layout/sheetGeometry";
import { Backdrop } from "@/components/ui/Backdrop";
import { useDevice } from "@/lib/device/DeviceProvider";
import { useTheme } from "@/lib/theme/ThemeContext";
import { sheetSpring } from "@/lib/design/motion";
import { boxShadow, sheetPrimitive, timingsNamed } from "@/lib/design/tokens";

export interface SheetProps {
  isOpen: boolean;
  onClose: () => void;
  // Detents as a share of the display ("50%", 90): the sheet opens at the first and the grabber drags between them.
  // A picker derives its own from its top gap.
  snapPoints?: (string | number)[];
  children: React.ReactNode;
  /** Horizontal padding inside the scrollable content area. Default 0 so list rows go edge-to-edge. */
  contentPaddingHorizontal?: number;
  /** Nodes rendered inside the sheet's Modal but OUTSIDE the card — useful for dialogs that need to center against the full display, not against a 75%-height card. */
  overlays?: React.ReactNode;
  className?: string;
  testID?: string;
  /** The grabber says the sheet can be resized, so a one-detent sheet has none; its `<SheetHeader>` carries the drag. */
  hasGrabber?: boolean;
  /** False lets the content run under the home indicator; the sheet then pads its own scroll for it. */
  hasBottomInset?: boolean;
  /** False keeps the page behind sharp under the scrim, as the model sheet's frames draw it. */
  isScrimBlurred?: boolean;
  /** "detents" sizes the card by `snapPoints`. "floating" is a small fixed card sized by its content, every corner at the
   * top radius, riding just above the keyboard (Edit Fact). "bare" draws no card: the children are the cards (an action sheet). */
  layout?: "detents" | "floating" | "bare";
  /** "picker" becomes the centred model modal on regular width; "sheet" stays at the foot on every device. */
  kind?: "sheet" | "picker";
}

// Capsule-continuous corners — looser at the bottom so the card hugs the display curve. Shared by the ring wrapper, the clipped body, and the specular overlay so all three hug the same curve.
const cardRadii = {
  borderTopLeftRadius: sheetPrimitive.cornerRadiusTop,
  borderTopRightRadius: sheetPrimitive.cornerRadiusTop,
  borderBottomLeftRadius: sheetPrimitive.cornerRadiusBottom,
  borderBottomRightRadius: sheetPrimitive.cornerRadiusBottom,
} as const;

// A floating card clears the display's corners, so it rounds evenly at the top radius.
const FLOATING_RADII = { borderRadius: sheetPrimitive.cornerRadiusTop } as const;

// design: 00-components.html#Components · Sheets and alerts
export function Sheet({
  isOpen,
  onClose,
  snapPoints = [],
  children,
  contentPaddingHorizontal = 0,
  overlays,
  className,
  testID,
  hasGrabber = false,
  hasBottomInset = true,
  isScrimBlurred = true,
  layout = "detents",
  kind = "sheet",
}: SheetProps): React.ReactElement {
  const { resolved } = useTheme();
  const { insets, regions } = useDevice();
  const presentation = usePresentation(kind);
  const modal = presentation.style === "modal" ? presentation : null;
  // Each detent is a card height; a drag resizes the card between them, and past the lowest one it slides away.
  const { detents, offscreen } = sheetGeometry(regions.sheet, kind === "picker" ? [pickerSnapPoint(regions.sheet)] : snapPoints);
  // `translateY` is the rest offset (0=open, offscreen=closed); `dragY` is the live finger offset added during a pan.
  const translateY = useSharedValue<number>(offscreen);
  // Reduce Motion: the card fades in place instead of sliding (70-system behaviour spec), as a centred modal always does.
  const isReduced = useReducedMotion() || modal !== null;
  const cardOpacity = useSharedValue<number>(1);
  const dragY = useSharedValue<number>(0);
  // Keep the Modal mounted through the slide-down so children don't flicker out before the animation ends.
  const [isMounted, setIsMounted] = React.useState<boolean>(isOpen);
  const openDetents = useSharedValue<number[]>(detents);
  const cardHeight = useSharedValue<number>(detents[0]);
  // The height a drag started from; 0 between drags.
  const startHeight = useSharedValue<number>(0);
  // The rows and the window take a while to come up: the card waits for them, or most of its slide would go unseen.
  const isShownRef = React.useRef<boolean>(false);
  // JS bridge for the worklet — Reanimated callbacks can't call React setters directly.
  const setMountedFromWorklet = useCallback((next: boolean): void => {
    if (!next) isShownRef.current = false;
    setIsMounted(next);
  }, []);
  const arrive = (): void => {
    if (isReduced) {
      cardOpacity.value = withTiming(1, { duration: timingsNamed.sheetSlide, reduceMotion: ReduceMotion.Never });
      return;
    }
    translateY.value = withTiming(0, {
      duration: timingsNamed.sheetSlide,
      easing: Easing.out(Easing.cubic),
    });
  };
  const handleShow = (): void => {
    isShownRef.current = true;
    if (isOpen) arrive();
  };
  const isPrevOpenRef = React.useRef<boolean>(isOpen);
  useEffect(() => {
    // Close a field's keyboard while it is still on screen: torn down with the Modal's window, it hid without the
    // keyboard state hearing it, so the page kept laying out for a keyboard that was gone (text under the composer).
    if (isPrevOpenRef.current && !isOpen) Keyboard.dismiss();
    isPrevOpenRef.current = isOpen;
    if (isOpen) {
      setIsMounted(true);
      // Reset live drag so the open animation always starts from the true offscreen position, at the first detent.
      dragY.value = 0;
      openDetents.value = detents;
      cardHeight.value = detents[0];
      if (isReduced) translateY.value = 0;
      cardOpacity.value = isReduced ? 0 : 1;
      // Reopened while still sliding away: its window never left.
      if (isShownRef.current) arrive();
    } else if (isReduced) {
      cardOpacity.value = withTiming(
        0,
        { duration: timingsNamed.sheetSlide, reduceMotion: ReduceMotion.Never },
        (isFinished) => {
          "worklet";
          if (isFinished) runOnJS(setMountedFromWorklet)(false);
        },
      );
    } else {
      translateY.value = withTiming(
        offscreen,
        {
          duration: timingsNamed.sheetSlide,
          easing: Easing.in(Easing.cubic),
        },
        (finished) => {
          "worklet";
          if (finished) runOnJS(setMountedFromWorklet)(false);
        },
      );
    }
    // Detents are read when the sheet opens; a rotation while open keeps the one the sheet sits at.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, translateY, dragY, setMountedFromWorklet]);
  // `activeOffsetY: [10, 9999]` — pan only claims the gesture after ~10pt down, so taps on the title still fire.
  const panGesture = Gesture.Pan()
    .activeOffsetY([10, 9999])
    .onUpdate((e) => {
      "worklet";
      if (startHeight.value === 0) startHeight.value = cardHeight.value;
      const [lowest, tallest] = [Math.min(...openDetents.value), Math.max(...openDetents.value)];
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
      const lowest = Math.min(...openDetents.value);
      const isFromLowest = startHeight.value <= lowest;
      startHeight.value = 0;
      const isFling = e.velocityY > sheetPrimitive.dismissVelocityThreshold;
      // Pulled past the lowest detent by the dismiss distance, or flung down from it, the sheet closes.
      if (dragY.value > sheetPrimitive.dismissDistanceThreshold || (isFling && isFromLowest)) {
        // The useEffect drives the timing-to-offscreen; `dragY` stays put so the slide continues from the finger.
        runOnJS(onClose)();
        return;
      }
      // Otherwise it settles on the detent nearest where the throw would carry it.
      const projected = cardHeight.value - dragY.value - e.velocityY * sheetPrimitive.detentProjection;
      let target = openDetents.value[0];
      for (const height of openDetents.value) {
        if (Math.abs(height - projected) < Math.abs(target - projected)) target = height;
      }
      cardHeight.value = withSpring(target, sheetSpring);
      dragY.value = withSpring(0, sheetSpring);
    });
  const isDetents = layout === "detents";
  const isFloating = layout === "floating";
  // A centred modal has its size from the spec and no drag: neither detents nor a grabber apply.
  const isSized = isDetents && modal === null;
  const isSizedShared = useSharedValue<boolean>(isSized);
  useEffect(() => {
    isSizedShared.value = isSized;
  }, [isSized, isSizedShared]);
  const isGrabbed = hasGrabber && modal === null;
  const keyboardHeight = useKeyboardState((st) => (isFloating ? st.height : 0));
  const slideStyle = useAnimatedStyle(() => {
    const transform = [{ translateY: translateY.value + dragY.value }];
    return isSizedShared.value
      ? { height: cardHeight.value, opacity: cardOpacity.value, transform }
      : { opacity: cardOpacity.value, transform };
  });
  const radii = modal !== null ? { borderRadius: modal.radius } : isFloating ? FLOATING_RADII : cardRadii;
  // 6pt off the bare display edge — the 58pt bottom radii exist to hug the device corner curve.
  const frame =
    modal !== null
      ? { left: modal.rect.x, top: modal.rect.y, width: modal.rect.width, height: modal.rect.height }
      : {
          left: sheetPrimitive.insetMargin,
          right: sheetPrimitive.insetMargin,
          bottom: isFloating ? Math.max(keyboardHeight, insets.bottom) + sheetPrimitive.insetMargin : sheetPrimitive.insetMargin,
        };
  return (
    <Presenter isOpen={isMounted} onRequestClose={onClose} onShow={handleShow} hasToasts testID={testID}>
      <Backdrop isOpen={isOpen} onPress={onClose} accessibilityLabel="Dismiss sheet">
        {/* Faint blur turns the dimmed background into bokeh rather than a flat wash. iOS only — Android's BlurView fallback is too uneven. */}
        {Platform.OS === "ios" && isScrimBlurred ? (
          <BlurView
            tint={resolved === "dark" ? "dark" : "light"}
            intensity={sheetPrimitive.scrimBlurIntensity}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
        ) : null}
      </Backdrop>
      {layout === "bare" ? (
        <Animated.View
          className={clsx("absolute inset-x-0 bottom-0", className)}
          style={slideStyle}
          pointerEvents="box-none"
        >
          {children}
        </Animated.View>
      ) : (
        <Animated.View
          className={className}
          // Glass ring stays on this unclipped wrapper — Fabric drops outset box shadows under overflow:hidden.
          style={[{ position: "absolute", ...frame, boxShadow: boxShadow.sheet[resolved], ...radii }, slideStyle]}
        >
          <View
            className={isDetents ? "flex-1 bg-surface-raised" : "bg-surface-raised"}
            // Card extends under the home indicator, so the content pads for it internally.
            style={{
              ...radii,
              overflow: "hidden",
              paddingBottom: hasBottomInset && !isFloating && modal === null ? insets.bottom : 0,
            }}
          >
            {/* Grabber zone — owns the pan gesture. The title row is <SheetHeader>, rendered by each sheet as content. */}
            {isGrabbed ? (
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
              style={{ paddingHorizontal: contentPaddingHorizontal, paddingTop: isGrabbed ? 0 : sheetPrimitive.headTop }}
            >
              <SheetPanContext.Provider value={hasGrabber || modal !== null ? null : panGesture}>{children}</SheetPanContext.Provider>
            </View>
          </View>
        </Animated.View>
      )}
      {/* Overlays — modals/dialogs that should center against the full display, not against the sheet card. Rendered AFTER the card so they paint above it within the same Modal layer. */}
      {overlays}
    </Presenter>
  );
}
