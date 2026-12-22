// A sent photo, full screen on black in both themes. × closes, so does a swipe down (the photo follows the finger and
// the chat shows through); Share opens the share sheet; pinch and double tap zoom; a tap hides the bar.

import { Image } from "expo-image";
import React, { useCallback, useEffect, useState } from "react";
import { Share, StatusBar, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Share2 from "lucide-react-native/icons/share";
import X from "lucide-react-native/icons/x";
import { Presenter } from "@/components/layout/Presenter";
import { useDevice } from "@/lib/device/DeviceProvider";
import { Icon } from "@/components/ui/Icon";
import { Pressable } from "@/components/ui/Pressable";
import { Text } from "@/components/ui/Text";
import { surfaceSpring } from "@/lib/design/motion";
import { componentLayout } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";

const VIEWER = componentLayout.photoViewer;
const BAR_FADE_MS = 160;
// How far a drag down has to travel before the black has fully let go of the chat behind it.
const BACKDROP_FADE_DISTANCE = 400;
// The black never fades below this mid-drag, so the photo keeps its contrast while the chat shows through.
const BACKDROP_MIN_OPACITY = 0.25;
const SUBTITLE_OPACITY = 0.7;
// A pinch may shrink the photo this far while the fingers are down; it springs back to fit on release.
const MIN_PINCH_SCALE = 0.6;
// At rest a drag is a dismiss: the photo follows the finger down fully and sideways only this much.
const DISMISS_DRAG_SIDEWAYS = 0.4;
// Just above 1, so a pinch that springs back to fit is not mistaken for a zoomed photo.
const ZOOMED_SCALE_THRESHOLD = 1.01;

export interface PhotoViewerProps {
  isOpen: boolean;
  uri: string;
  filename: string;
  // "Today, 9:41 AM"
  stamp: string;
  onClose: () => void;
}

// design: 10-home.html#Home · photo viewer
export function PhotoViewer({ isOpen, uri, filename, stamp, onClose }: PhotoViewerProps): React.ReactElement {
  const colors = useThemeColors();
  const { insets } = useDevice();
  const [isBarShown, setIsBarShown] = useState<boolean>(true);
  const scale = useSharedValue<number>(1);
  const savedScale = useSharedValue<number>(1);
  const x = useSharedValue<number>(0);
  const y = useSharedValue<number>(0);
  const savedX = useSharedValue<number>(0);
  const savedY = useSharedValue<number>(0);
  const barOpacity = useSharedValue<number>(1);
  useEffect(() => {
    if (!isOpen) return;
    scale.value = 1;
    savedScale.value = 1;
    x.value = 0;
    y.value = 0;
    setIsBarShown(true);
  }, [isOpen, scale, savedScale, x, y]);
  const toggleBar = useCallback((): void => setIsBarShown((prev) => !prev), []);
  useEffect(() => {
    barOpacity.value = withTiming(isBarShown ? 1 : 0, { duration: BAR_FADE_MS });
  }, [isBarShown, barOpacity]);
  const handleShare = useCallback((): void => {
    Share.share({ url: uri }).catch((err: unknown) => console.warn("PhotoViewer: share failed", err));
  }, [uri]);
  const pinch = Gesture.Pinch()
    .onUpdate((e) => {
      scale.value = Math.min(VIEWER.maxZoom, Math.max(MIN_PINCH_SCALE, savedScale.value * e.scale));
    })
    .onEnd(() => {
      if (scale.value <= 1) {
        scale.value = withSpring(1, surfaceSpring);
        x.value = withSpring(0, surfaceSpring);
        y.value = withSpring(0, surfaceSpring);
        savedScale.value = 1;
        savedX.value = 0;
        savedY.value = 0;
      } else {
        savedScale.value = scale.value;
      }
    });
  const pan = Gesture.Pan()
    .maxPointers(1)
    .onStart(() => {
      savedX.value = x.value;
      savedY.value = y.value;
    })
    .onUpdate((e) => {
      if (scale.value > ZOOMED_SCALE_THRESHOLD) {
        x.value = savedX.value + e.translationX;
        y.value = savedY.value + e.translationY;
      } else {
        // At rest a drag is a dismiss: the photo follows the finger down (and up, a little).
        y.value = e.translationY;
        x.value = e.translationX * DISMISS_DRAG_SIDEWAYS;
      }
    })
    .onEnd((e) => {
      if (scale.value > ZOOMED_SCALE_THRESHOLD) return;
      if (e.translationY > VIEWER.dismissDistance || e.velocityY > VIEWER.dismissVelocity) {
        runOnJS(onClose)();
      } else {
        x.value = withSpring(0, surfaceSpring);
        y.value = withSpring(0, surfaceSpring);
      }
    });
  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      const isZoomed = scale.value > ZOOMED_SCALE_THRESHOLD;
      scale.value = withSpring(isZoomed ? 1 : VIEWER.doubleTapZoom, surfaceSpring);
      savedScale.value = isZoomed ? 1 : VIEWER.doubleTapZoom;
      x.value = withSpring(0, surfaceSpring);
      y.value = withSpring(0, surfaceSpring);
      savedX.value = 0;
      savedY.value = 0;
    });
  const singleTap = Gesture.Tap()
    .numberOfTaps(1)
    .requireExternalGestureToFail(doubleTap)
    .onEnd(() => runOnJS(toggleBar)());
  const gesture = Gesture.Race(Gesture.Simultaneous(pinch, pan), Gesture.Exclusive(doubleTap, singleTap));
  const photoStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }],
  }));
  const blackStyle = useAnimatedStyle(() => ({
    opacity: interpolate(Math.abs(y.value), [0, BACKDROP_FADE_DISTANCE], [1, BACKDROP_MIN_OPACITY], "clamp"),
  }));
  const barStyle = useAnimatedStyle(() => ({
    opacity: barOpacity.value * interpolate(Math.abs(y.value), [0, VIEWER.dismissDistance], [1, 0], "clamp"),
  }));
  return (
    <Presenter isOpen={isOpen} onRequestClose={onClose} animation="fade">
      <StatusBar hidden />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.shadow }, blackStyle]} />
      <GestureDetector gesture={gesture}>
        <Animated.View style={[StyleSheet.absoluteFill, photoStyle]}>
          <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="contain" accessibilityLabel={filename} />
        </Animated.View>
      </GestureDetector>
      <Animated.View
        pointerEvents={isBarShown ? "box-none" : "none"}
        className="absolute flex-row items-center justify-between"
        style={[{ top: insets.top + componentLayout.floatingHeader.topGap, left: VIEWER.sideInset, right: VIEWER.sideInset }, barStyle]}
      >
        <Pressable
          onPress={onClose}
          accessibilityLabel="Close"
          className="items-center justify-center rounded-full"
          style={{ width: VIEWER.buttonSize, height: VIEWER.buttonSize, backgroundColor: colors.fillSecondary }}
        >
          <Icon icon={X} size="orb" stroke="heavy" color={colors.primaryForeground} />
        </Pressable>
        <View className="items-center">
          <Text variant="subhead" weight="semibold" style={{ color: colors.primaryForeground }} numberOfLines={1}>
            {filename}
          </Text>
          <Text variant="caption1" style={{ color: colors.primaryForeground, opacity: SUBTITLE_OPACITY }}>
            {stamp}
          </Text>
        </View>
        <Pressable
          onPress={handleShare}
          accessibilityLabel="Share"
          className="items-center justify-center rounded-full"
          style={{ width: VIEWER.buttonSize, height: VIEWER.buttonSize, backgroundColor: colors.fillSecondary }}
        >
          <Icon icon={Share2} size="xl" stroke="heavy" color={colors.primaryForeground} />
        </Pressable>
      </Animated.View>
    </Presenter>
  );
}
