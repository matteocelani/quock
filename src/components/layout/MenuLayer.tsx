// A Menu opened over the screen: the backdrop that dismisses it, the lifted preview of what was pressed, and the menu
// placed from that source (below it, or above when there is no room), opening out of it and fading on close.

import { BlurView } from "expo-blur";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { Presenter } from "@/components/layout/Presenter";
import { estimateMenuHeight, Menu, useMenuWidth, type MenuAction, type MenuSection } from "@/components/patterns/Menu";
import { Backdrop } from "@/components/ui/Backdrop";
import { springEasing, surfaceSpring } from "@/lib/design/motion";
import { componentLayout, timings, zLayer } from "@/lib/design/tokens";
import { useDevice } from "@/lib/device/DeviceProvider";
import { useDismissable } from "@/lib/hooks/useDismissable";
import type { PoseKind, Rect, Size } from "@/lib/device/types";
import { useTheme, useThemeColors } from "@/lib/theme/ThemeContext";
import type { AnchorRect } from "@/lib/types/geometry";

const M = componentLayout.menu;

// "dim" blurs and dims the page under a lifted preview; "dimOverSheet" adds the clear glass a sheet's scrim already
// darkens, so the second dim does not go muddy.
export type MenuBackdrop = "none" | "dim" | "dimOverSheet";

export type MenuEdge = { left: number } | { right: number };

export interface MenuLayerProps {
  isOpen: boolean;
  // The source in window points: the menu opens from its bottom edge, or ends at its top edge when flipped above.
  anchor: AnchorRect;
  gap?: number;
  edge: MenuEdge;
  sections: readonly MenuSection[];
  title?: string;
  width?: number;
  backdrop?: MenuBackdrop;
  // The pressed element drawn lifted, positioned by the caller in the same window points.
  preview?: React.ReactNode;
  // Its own window, for a menu opened from inside a panel that clips or sits under other layers.
  isModal?: boolean;
  onClose: () => void;
  // After the exit, once the layer (and with isModal its window) has gone.
  onClosed?: () => void;
  testID?: string;
}

interface Placement {
  top: number;
  isFlipped: boolean;
  // How far the preview moves up so a menu that fits neither below nor above still clears it, as iOS does.
  previewShift: number;
}

export function placeMenu(
  anchor: AnchorRect,
  height: number,
  gap: number,
  bounds: { top: number; bottom: number },
): Placement {
  const below = anchor.bottom + gap;
  if (below + height <= bounds.bottom) return { top: below, isFlipped: false, previewShift: 0 };
  const above = anchor.top - gap - height;
  if (above >= bounds.top) return { top: above, isFlipped: true, previewShift: 0 };
  const previewShift = Math.max(bounds.top - anchor.top, bounds.bottom - height - below);
  return { top: Math.max(bounds.top, Math.min(below + previewShift, bounds.bottom - height)), isFlipped: false, previewShift };
}

// Edges are in window points, as anchors are measured: a menu widened for large text, or opened beside the Duo's system
// bar, stays on the display.
export function placeMenuEdge(edge: MenuEdge, menuWidth: number, window: Pick<Size, "width">, display: Rect): MenuEdge {
  if ("left" in edge) return { left: Math.min(edge.left, display.x + display.width - menuWidth - M.sideInset) };
  const trailing = window.width - display.x - display.width + M.sideInset;
  return { right: Math.min(Math.max(edge.right, trailing), window.width - display.x - menuWidth - M.sideInset) };
}

interface OpenedIn {
  window: Size;
  pose: PoseKind;
}

type Shown = Omit<MenuLayerProps, "isOpen" | "isModal" | "onClose" | "onClosed" | "testID">;

export function MenuLayer({ isOpen, isModal = false, onClose, onClosed, testID, ...content }: MenuLayerProps): React.ReactElement | null {
  const { resolved } = useTheme();
  const colors = useThemeColors();
  // Menus stay on the display: the window less the Duo's rail.
  const { insets, window, regions, pose } = useDevice();
  const { display } = regions;
  // The last open content stays drawn through the fade-out, when the caller has already cleared it.
  const shownRef = useRef<Shown>(content);
  if (isOpen) shownRef.current = content;
  const shown = shownRef.current;
  const menuWidth = useMenuWidth(shown.width);
  const [isMounted, setIsMounted] = useState<boolean>(isOpen);
  const [measuredHeight, setMeasuredHeight] = useState<number | null>(null);
  const progress = useSharedValue(0);
  const isOpenRef = useRef<boolean>(isOpen);
  isOpenRef.current = isOpen;
  // The exit's completion lands a frame late on the JS thread: a menu reopened meanwhile must stay.
  const unmount = useCallback((): void => {
    if (isOpenRef.current) return;
    setIsMounted(false);
    setMeasuredHeight(null);
  }, []);
  useEffect(() => {
    if (isOpen) {
      setIsMounted(true);
      progress.value = withSpring(1, surfaceSpring);
      return;
    }
    progress.value = withTiming(0, { duration: timings.fast, easing: springEasing }, (isFinished) => {
      "worklet";
      if (isFinished) runOnJS(unmount)();
    });
    return () => {
      cancelAnimation(progress);
    };
  }, [isOpen, progress, unmount]);
  // An effect, so it runs after the commit that took the window down, not in the same one.
  const isPrevMountedRef = useRef<boolean>(isMounted);
  useEffect(() => {
    if (isPrevMountedRef.current && !isMounted) onClosed?.();
    isPrevMountedRef.current = isMounted;
  }, [isMounted, onClosed]);
  // A Modal takes the hardware back itself; an inline layer has to, or back would pop the route under the menu.
  useDismissable(isOpen && !isModal, onClose);
  // The anchor was measured in the window it opened in: turned, folded or bent under it, the menu closes, as the system's
  // do.
  const openedInRef = useRef<OpenedIn | null>(null);
  useEffect(() => {
    const openedIn = openedInRef.current;
    openedInRef.current = isOpen ? (openedIn ?? { window, pose }) : null;
    if (!isOpen || openedIn === null) return;
    const { width, height } = openedIn.window;
    if (width !== window.width || height !== window.height || openedIn.pose !== pose) onClose();
  }, [isOpen, window, pose, onClose]);
  const fadeStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, progress.value) }));
  const menuStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, progress.value),
    transform: [{ scale: M.scaleFrom + (1 - M.scaleFrom) * progress.value }],
  }));
  if (!isMounted) return null;
  const height = measuredHeight ?? estimateMenuHeight(shown.sections, shown.title !== undefined);
  const { top, isFlipped, previewShift } = placeMenu(shown.anchor, height, shown.gap ?? M.previewGap, {
    top: display.y + insets.top,
    bottom: display.y + display.height - insets.bottom,
  });
  const isLeading = "left" in shown.edge;
  const edge = placeMenuEdge(shown.edge, menuWidth, window, display);
  // Each row closes the menu after its own action, so callers only say what the row does.
  const sections = shown.sections.map((section) =>
    section.map(
      (action): MenuAction => ({
        ...action,
        onPress: (): void => {
          action.onPress();
          onClose();
        },
      }),
    ),
  );
  const backdrop = shown.backdrop ?? "none";
  const layer = (
    <View
      style={[StyleSheet.absoluteFill, { zIndex: zLayer.menu }]}
      pointerEvents={isOpen ? "box-none" : "none"}
      accessibilityViewIsModal
      onAccessibilityEscape={onClose}
      testID={testID}
    >
      <Backdrop variant="clear" progress={progress} onPress={onClose} accessibilityLabel="Close menu">
        {backdrop === "none" ? null : Platform.OS !== "ios" ? (
          // Android's blur fallback is a flat tint, so the washes tuned beside a blur give way to one blur-free scrim.
          <View pointerEvents="none" className="absolute inset-0 bg-scrim" />
        ) : (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <BlurView intensity={M.backdropBlur} tint="default" style={StyleSheet.absoluteFill} />
            {backdrop === "dimOverSheet" ? (
              <>
                <View style={[StyleSheet.absoluteFill, { backgroundColor: M.backdropTint[resolved] }]} />
                <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrimExcerpt }]} />
              </>
            ) : (
              <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrimSheet }]} />
            )}
          </View>
        )}
      </Backdrop>
      {shown.preview !== undefined ? (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ translateY: previewShift }] }, fadeStyle]}>
          {shown.preview}
        </Animated.View>
      ) : null}
      <Animated.View
        onLayout={(event): void => setMeasuredHeight(event.nativeEvent.layout.height)}
        style={[
          {
            position: "absolute",
            top,
            ...edge,
            // Opens out of the corner nearest its source.
            transformOrigin: `${isLeading ? "0%" : "100%"} ${isFlipped ? "100%" : "0%"}`,
          },
          menuStyle,
        ]}
      >
        <Menu sections={sections} title={shown.title} width={shown.width} />
      </Animated.View>
    </View>
  );
  if (!isModal) return layer;
  return (
    <Presenter isOpen onRequestClose={onClose}>
      {layer}
    </Presenter>
  );
}
