// A sent photo, full screen on black in both themes. × closes, so does a swipe down (the photo follows the finger and
// the chat shows through); Share opens the share sheet; pinch and double tap zoom; a tap hides the bar.

import { Image, type ImageLoadEventData } from "expo-image";
import React, { useCallback, useEffect, useRef, useState } from "react";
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
import { MacPhotoSteps } from "@/components/mac/thread/MacPhotoSteps";
import { sharePhoto } from "@/components/mac/thread/photoActions";
import { useDevice } from "@/lib/device/DeviceProvider";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import { photoShareFailedToast } from "@/lib/hooks/systemToasts";
import { useToast } from "@/lib/hooks/useToast";
import { MacKeys, type MacKey, type MacKeysHandle } from "@/lib/mac/MacKeys";
import { IconButton } from "@/components/ui/IconButton";
import { Text } from "@/components/ui/Text";
import { surfaceSpring } from "@/lib/design/motion";
import { componentLayout } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";

const FILL = { width: "100%", height: "100%" } as const;
const VIEWER = componentLayout.photoViewer;
const CLOSE_KEYS: readonly MacKey[] = ["escape", "space"];
const STEP_KEYS: readonly MacKey[] = [...CLOSE_KEYS, "left", "right"];
// Just above 1, so a pinch that springs back to fit is not mistaken for a zoomed photo.
const ZOOMED_SCALE_THRESHOLD = 1.01;

export interface PhotoViewerProps {
  isOpen: boolean;
  uri: string;
  filename: string;
  // "Today, 9:41 AM"
  stamp: string;
  onClose: () => void;
  // The next picture of the same message, and the one before (Mac).
  onStep?: (step: 1 | -1) => void;
}

// design: 10-home.html#Home · photo viewer
export function PhotoViewer({ isOpen, uri, filename, stamp, onClose, onStep }: PhotoViewerProps): React.ReactElement {
  const colors = useThemeColors();
  // Black fills the window; the photo keeps to the display, clear of the Duo's system bar, and its controls to the region
  // alerts take, clear of a fold. On a table the photo stands with them, above the fold.
  const { insets, margin, pose, regions, window } = useDevice();
  const { alert, display } = regions;
  const barTop = insets.top + componentLayout.floatingHeader.topGap;
  const belowBar = barTop + componentLayout.floatingHeader.orbHeight + componentLayout.toast.topOffset;
  const isOnTable = pose === "tabletop";
  // In a Mac window the photo keeps clear of the toolbar and the edges, as in Quick Look.
  const side = onStep === undefined ? margin : margin * 2 + componentLayout.iconButton.circle.lg.size;
  const photoArea = IS_MAC_BUILD ? { top: belowBar, bottom: margin, left: side, right: side } : {
    top: isOnTable ? belowBar : 0,
    bottom: isOnTable ? window.height - alert.y - alert.height : 0,
    left: display.x,
    right: window.width - display.x - display.width,
  };
  // A small picture keeps its own size on a large window; "scale-down" cuts one a little larger than its room.
  const [naturalSize, setNaturalSize] = useState<{ maxWidth: number; maxHeight: number }>();
  const handleLoad = ({ source }: ImageLoadEventData): void => {
    if (IS_MAC_BUILD) setNaturalSize({ maxWidth: source.width, maxHeight: source.height });
  };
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
    // A window that turns, opens or folds lays the photo out again, so a zoom or a pan of the old size starts over.
  }, [isOpen, uri, display.width, display.height, isOnTable, scale, savedScale, x, y]);
  const toggleBar = useCallback((): void => setIsBarShown((prev) => !prev), []);
  useEffect(() => {
    barOpacity.value = withTiming(isBarShown ? 1 : 0, { duration: VIEWER.barFadeMs });
  }, [isBarShown, barOpacity]);
  const toast = useToast();
  // Annotated because Try Again hands the toast this same callback.
  const handleShare: () => void = useCallback((): void => {
    (IS_MAC_BUILD ? sharePhoto(uri, filename) : Share.share({ url: uri })).catch((err: unknown) => {
      console.warn("PhotoViewer: share failed", err);
      toast(photoShareFailedToast(handleShare));
    });
  }, [filename, uri, toast]);
  const pinch = Gesture.Pinch()
    .onUpdate((e) => {
      scale.value = Math.min(VIEWER.maxZoom, Math.max(VIEWER.minPinchScale, savedScale.value * e.scale));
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
        // At rest a drag is a dismiss: the photo follows the finger fully up and down, damped sideways.
        y.value = e.translationY;
        x.value = e.translationX * VIEWER.dismissDragSideways;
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
  // A click closes it on the Mac, as Escape and Space do.
  const handleTap = IS_MAC_BUILD ? onClose : toggleBar;
  const singleTap = Gesture.Tap()
    .numberOfTaps(1)
    .requireExternalGestureToFail(doubleTap)
    .onEnd(() => runOnJS(handleTap)());
  const gesture = Gesture.Race(Gesture.Simultaneous(pinch, pan), Gesture.Exclusive(doubleTap, singleTap));
  const photoStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }],
  }));
  const blackStyle = useAnimatedStyle(() => ({
    opacity: interpolate(Math.abs(y.value), [0, VIEWER.backdropFadeDistance], [1, VIEWER.backdropMinOpacity], "clamp"),
  }));
  const barStyle = useAnimatedStyle(() => ({
    opacity: barOpacity.value * interpolate(Math.abs(y.value), [0, VIEWER.dismissDistance], [1, 0], "clamp"),
  }));
  const keys = useRef<MacKeysHandle>(null);
  const handleKey = (key: MacKey): void => {
    if (key === "left" || key === "right") onStep?.(key === "left" ? -1 : 1);
    else onClose();
  };
  const content = (
    <>
      <StatusBar hidden />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.shadow }, blackStyle]} />
      <GestureDetector gesture={gesture}>
        <View style={StyleSheet.absoluteFill}>
          <Animated.View className="items-center justify-center" style={[StyleSheet.absoluteFill, photoArea, photoStyle]}>
            {/* Never on disk: that copy would outlive the chat. */}
            <Image source={{ uri }} cachePolicy="memory" style={[FILL, naturalSize]} contentFit="contain" accessibilityLabel={filename} onLoad={handleLoad} />
          </Animated.View>
        </View>
      </GestureDetector>
      <Animated.View
        pointerEvents={isBarShown ? "box-none" : "none"}
        className="absolute flex-row items-center justify-between"
        style={[
          {
            top: barTop,
            left: alert.x + margin,
            right: window.width - alert.x - alert.width + margin,
          },
          barStyle,
        ]}
      >
        <IconButton variant="circle" size="lg" isOnMedia icon={X} iconSize="orb" onPress={onClose} accessibilityLabel="Close" />
        <View className="shrink items-center">
          <Text variant="subhead" weight="semibold" style={{ color: colors.primaryForeground }} numberOfLines={1}>
            {filename}
          </Text>
          <Text variant="caption1" style={{ color: colors.primaryForeground, opacity: VIEWER.subtitleOpacity }}>
            {stamp}
          </Text>
        </View>
        <IconButton
          variant="circle"
          size="lg"
          isOnMedia
          icon={Share2}
          iconSize="xl"
          onPress={handleShare}
          accessibilityLabel="Share"
        />
      </Animated.View>
    </>
  );
  return (
    // Hosts the window's toasts, so a failed share says so over the photo instead of under it.
    <Presenter
      isOpen={isOpen}
      onRequestClose={onClose}
      {...(IS_MAC_BUILD ? { onShow: (): void => keys.current?.focus() } : {})}
      animation="fade"
      hasToasts
      toastArea={{ x: alert.x, width: alert.width, top: belowBar }}
    >
      {IS_MAC_BUILD ? (
        <MacKeys ref={keys} isFocusable keys={onStep === undefined ? CLOSE_KEYS : STEP_KEYS} onKey={handleKey} style={StyleSheet.absoluteFill}>
          {content}
          {onStep !== undefined ? <MacPhotoSteps onStep={onStep} margin={margin} /> : null}
        </MacKeys>
      ) : (
        content
      )}
    </Presenter>
  );
}
