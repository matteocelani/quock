// Bottom sheet via Reanimated 4 + Gesture.Pan grabber; on regular width `presentation.ts` centres the same card instead. iOS 27 floating card: 6pt insets off the bare display edge (the card extends under the home indicator; content pads for it internally), 34/58 capsule corners, glass shadow ring, `scrimSheet` dim scrim.

import clsx from "clsx";
import { BlurView } from "expo-blur";
import React, { useEffect, useState } from "react";
import { Platform, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { Presenter } from "@/components/layout/Presenter";
import { cardToastArea } from "@/components/layout/toastArea";
import { SheetBottomInsetContext, usePresentation, type PresentationKind, type PresentationLayout } from "@/components/layout/presentation";
import { SheetPanContext } from "@/components/layout/SheetDragZone";
import { cardFrame, centredKeyboardLift, matchDetent, pickerSnapPoint, sheetGeometry } from "@/components/layout/sheetGeometry";
import { useSheetPresence } from "@/components/layout/useSheetPresence";
import { Backdrop } from "@/components/ui/Backdrop";
import { useDevice } from "@/lib/device/DeviceProvider";
import { useSettledKeyboard } from "@/lib/device/settledKeyboard";
import { useKeyboardRise } from "@/lib/device/useKeyboardRise";
import { useTheme } from "@/lib/theme/ThemeContext";
import { sheetSpring } from "@/lib/design/motion";
import { boxShadow, componentLayout, sheetPrimitive } from "@/lib/design/tokens";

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
  layout?: PresentationLayout;
  /** Regular width centres both: "picker" at the model modal's size, "sheet" at the form sheet's. */
  kind?: PresentationKind;
  /** True once the card has arrived, false again when its window has gone: heavy content can wait for it. */
  onRestChange?: (isAtRest: boolean) => void;
}

// Capsule-continuous corners — looser at the bottom so the card hugs the display curve. Shared by the ring wrapper, the clipped body, and the specular overlay so all three hug the same curve.
const cardRadii = {
  borderTopLeftRadius: sheetPrimitive.cornerRadiusTop,
  borderTopRightRadius: sheetPrimitive.cornerRadiusTop,
  borderBottomLeftRadius: sheetPrimitive.cornerRadiusBottom,
  borderBottomRightRadius: sheetPrimitive.cornerRadiusBottom,
} as const;

const ACTION_SHEET = componentLayout.actionSheet;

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
  onRestChange,
}: SheetProps): React.ReactElement {
  const { resolved } = useTheme();
  const { insets, regions, window } = useDevice();
  const presentation = usePresentation(kind, layout);
  const isAtFoot = presentation.style === "sheet";
  // Each detent is a card height; a drag resizes the card between them, and past the lowest one it slides away.
  const { detents, offscreen } = sheetGeometry(regions.sheet, kind === "picker" ? [pickerSnapPoint(regions.sheet)] : snapPoints);
  const heights = presentation.style === "modal" ? [presentation.rect.height] : detents;
  // Reduce Motion: the card fades in place instead of sliding (70-system behaviour spec), as a centred card always does.
  const isReduced = useReducedMotion() || !isAtFoot;
  // The live finger offset of a pan, added to the card's rest offset.
  const dragY = useSharedValue<number>(0);
  const openDetents = useSharedValue<number[]>(heights);
  const cardHeight = useSharedValue<number>(heights[0]);
  // The height a drag started from; 0 between drags.
  const startHeight = useSharedValue<number>(0);
  const { isMounted, translateY, cardOpacity, scrimProgress, handleShow } = useSheetPresence({
    isOpen,
    isFading: isReduced,
    offscreen,
    // Reset live drag so the open animation always starts from the true offscreen position, at the first detent.
    onOpening: (): void => {
      dragY.value = 0;
      openDetents.value = heights;
      cardHeight.value = heights[0];
    },
    ...(onRestChange !== undefined ? { onRestChange } : {}),
  });
  // A window that changes size under an open sheet (a Duo opened, an iPad turned) resizes the card at the detent it sits at.
  useEffect(() => {
    cardHeight.value = matchDetent(cardHeight.value, openDetents.value, heights);
    openDetents.value = heights;
    // A drag the change cut short has no end to spring back on.
    dragY.value = 0;
    startHeight.value = 0;
    // Every height comes from the one region, so the first says whether they changed; `heights` is new on each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heights[0]]);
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
  const isBare = layout === "bare";
  // Set even for a centred modal: a height dropped from an animated style stays on the view, so it always has to be told.
  const isDetentsShared = useSharedValue<boolean>(isDetents);
  useEffect(() => {
    isDetentsShared.value = isDetents;
  }, [isDetents, isDetentsShared]);
  // A centred card has no detents to drag between and nothing to slide off: neither the grabber nor the pan applies.
  const isGrabbed = hasGrabber && isAtFoot;
  const keyboardHeight = useSettledKeyboard((st) => (isFloating && isAtFoot ? st.height : 0));
  const [contentHeight, setContentHeight] = useState<number>(0);
  const handleContentLayout = (e: LayoutChangeEvent): void => setContentHeight(e.nativeEvent.layout.height);
  const insetMargin = sheetPrimitive.insetMargin;
  const { maxHeight, ...frame } = cardFrame({
    presentation,
    window,
    insets,
    contentHeight,
    // 6pt off the bare display edge — the 58pt bottom radii exist to hug the device corner curve.
    side: isBare ? ACTION_SHEET.sideInset : insetMargin,
    foot: isBare
      ? Math.max(insets.bottom, ACTION_SHEET.bottomInset)
      : isFloating
        ? Math.max(keyboardHeight, insets.bottom) + insetMargin
        : insetMargin,
  });
  // Centred, the card types where it stands and moves with the keyboard only when that would cover it.
  const { progress: keyboardProgress, openHeight: keyboardOpenHeight } = useKeyboardRise();
  const isRiding = isFloating && !isAtFoot;
  const centredTop = frame.top ?? 0;
  const keyboardRoom = isRiding ? window.height - centredTop - contentHeight - insetMargin : window.height;
  const keyboardHeadroom = isRiding ? Math.max(0, centredTop - insets.top) : 0;
  const ride = useSharedValue({ room: keyboardRoom, headroom: keyboardHeadroom });
  useEffect(() => {
    ride.value = { room: keyboardRoom, headroom: keyboardHeadroom };
  }, [keyboardHeadroom, keyboardRoom, ride]);
  const slideStyle = useAnimatedStyle(() => {
    const lift = centredKeyboardLift(keyboardProgress.value * keyboardOpenHeight.value, ride.value.room, ride.value.headroom);
    const transform = [{ translateY: translateY.value + dragY.value + lift }];
    return isDetentsShared.value
      ? { height: cardHeight.value, opacity: cardOpacity.value, transform }
      : { opacity: cardOpacity.value, transform };
  });
  const radii = presentation.style !== "sheet" ? { borderRadius: presentation.radius } : isFloating ? FLOATING_RADII : cardRadii;
  // The card extends under the home indicator, so its content pads for it; a centred or a floating card never touches it.
  const bottomInset = isAtFoot && !isFloating ? insets.bottom : 0;
  const toastArea = presentation.style === "modal" ? cardToastArea(presentation.rect) : null;
  return (
    <Presenter isOpen={isMounted} onRequestClose={onClose} onShow={handleShow} hasToasts toastArea={toastArea} testID={testID}>
      <Backdrop progress={scrimProgress} onPress={onClose} accessibilityLabel="Dismiss sheet">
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
      {isBare ? (
        <Animated.View
          className={clsx("absolute", className)}
          // At accessibility sizes the choices can outgrow the display: they scroll under the status bar, Cancel stays put.
          style={[frame, { maxHeight }, slideStyle]}
          pointerEvents="box-none"
          onLayout={isAtFoot ? undefined : handleContentLayout}
        >
          {children}
        </Animated.View>
      ) : (
        <Animated.View
          className={className}
          // Glass ring stays on this unclipped wrapper — Fabric drops outset box shadows under overflow:hidden.
          style={[{ position: "absolute", ...frame, boxShadow: boxShadow.sheet[resolved], ...radii }, slideStyle]}
          onLayout={isRiding ? handleContentLayout : undefined}
        >
          <View
            className={isDetents ? "flex-1 bg-surface-raised" : "bg-surface-raised"}
            style={{
              ...radii,
              overflow: "hidden",
              paddingBottom: hasBottomInset ? bottomInset : 0,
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
              <SheetPanContext.Provider value={hasGrabber || !isAtFoot ? null : panGesture}>
                <SheetBottomInsetContext.Provider value={bottomInset}>{children}</SheetBottomInsetContext.Provider>
              </SheetPanContext.Provider>
            </View>
          </View>
        </Animated.View>
      )}
      {/* Overlays — modals/dialogs that should center against the full display, not against the sheet card. Rendered AFTER the card so they paint above it within the same Modal layer. */}
      {overlays}
    </Presenter>
  );
}
