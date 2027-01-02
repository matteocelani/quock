// One tall page that scrolls: a floating nav row on top, a pinned footer below, and the scroll edges and safe-area
// insets between them built in. Settings pages and onboarding fill its slots instead of laying out a scroller.

import React, { type ReactNode, type RefObject } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { useFormSheet, useWindowLayer } from "@/components/layout/FormSheet";
import { ScrollEdgeBlur } from "@/components/layout/ScrollEdgeBlur";
import { ScrollPageNav } from "@/components/layout/ScrollPageNav";
import { componentLayout, sheetPrimitive } from "@/lib/design/tokens";
import { useDevice } from "@/lib/device/DeviceProvider";
import { useTheme, useThemeColors } from "@/lib/theme/ThemeContext";

// One frame: the edge fades track every scroll frame.
const SCROLL_THROTTLE_MS = 16;

// "bar" is a pushed page's frosted band under the nav row; "fade" washes the page colour over the status bar.
export type ScrollPageTopEdge = "bar" | "fade" | "none";

export interface ScrollPageHandle {
  scrollToEnd: (isAnimated: boolean) => void;
}

export interface ScrollPageProps {
  children: ReactNode;
  // The nav row floats over the page when any of these is given: leading (a back orb), centred title, trailing.
  navLeading?: ReactNode;
  title?: string;
  // A 44pt balance when absent, or an action such as Save.
  navTrailing?: ReactNode;
  // Pinned under the body and measured, so the body scrolls clear of it; the page pads the home indicator under it.
  footer?: ReactNode;
  // Space from the nav row, or from the safe area without one, to the body.
  topGap?: number;
  // Space under the body: above the footer when one is pinned, otherwise never less than the safe area.
  bottomGap?: number;
  // The body's own layout (side padding, gaps); it wins over the insets above.
  contentStyle?: StyleProp<ViewStyle>;
  // The body's flex layout as classes (grow, alignment); contentStyle still wins where both set a key.
  contentClassName?: string;
  topEdge?: ScrollPageTopEdge;
  // How far the "fade" top edge reaches below the safe area.
  topFadeExtra?: number;
  // The page-colour wash content leaves by at the bottom (above the footer); none when absent.
  bottomFade?: number;
  // Shows the indicator, flashed once when the page is laid out, as iOS does for a page that runs long.
  hasScrollIndicator?: boolean;
  // Lets the scroller lift its content above the keyboard, for a page that edits text.
  hasKeyboardInsets?: boolean;
  // Absolute layers over the whole window, even from a page in a card: alerts, action sheets, menus.
  overlays?: ReactNode;
  // The space `overlays` are laid out in, the page's root or the window around its card: anchors are measured against it
  // (`anchorRelativeTo`).
  overlayOriginRef?: RefObject<View | null>;
  // Previews only: opens scrolled to the end, or this far, as a frame drawn below the fold is.
  isAtEnd?: boolean;
  initialScrollY?: number;
  scrollRef?: RefObject<ScrollPageHandle | null>;
  // Fires once the footer has measured, so the body's size is final; the height counts the insets and the footer in.
  onContentSizeChange?: (height: number) => void;
  testID?: string;
}

export function ScrollPage({
  children,
  navLeading,
  title,
  navTrailing,
  footer,
  topGap = 0,
  bottomGap = 0,
  contentStyle,
  contentClassName,
  topEdge = "none",
  topFadeExtra = 0,
  bottomFade = 0,
  hasScrollIndicator = false,
  hasKeyboardInsets = false,
  overlays,
  overlayOriginRef,
  isAtEnd = false,
  initialScrollY,
  scrollRef: handleRef,
  onContentSizeChange,
  testID,
}: ScrollPageProps): React.ReactElement {
  const colors = useThemeColors();
  const { resolved } = useTheme();
  const { insets, bar, pose, regions, window } = useDevice();
  const sheet = useFormSheet();
  const layers = useWindowLayer(overlays);
  const isLifted = layers.view !== undefined;
  React.useImperativeHandle<View | null, View | null>(isLifted ? overlayOriginRef : null, () => layers.view ?? null, [layers.view]);
  const surface = sheet === null ? colors.background : colors.surfaceRaised;
  const header = componentLayout.floatingHeader;
  const list = componentLayout.listSection;
  const hasNav = navLeading !== undefined || title !== undefined || navTrailing !== undefined;
  // The nav row sits right on the safe area, as in the frames (no floating-header gap).
  const navBottom = insets.top + (hasNav ? header.orbHeight : 0);
  const hasFooter = footer !== undefined;
  // A page with controls keeps clear of the Duo's rail, which holds them; one without is laid out by its caller.
  const railWidth = hasNav ? bar.railWidth : 0;
  // On a table the body ends at the fold and the footer rests on the base, so no control sits in the bend.
  const foldBottom = hasFooter && pose === "tabletop" ? window.height - regions.reading.y - regions.reading.height : 0;
  const [footerHeight, setFooterHeight] = React.useState<number>(0);
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  React.useImperativeHandle(handleRef, () => ({
    scrollToEnd: (isAnimated: boolean): void => scrollRef.current?.scrollToEnd({ animated: isAnimated }),
  }));
  const scrollY = useSharedValue(0);
  const contentHeight = useSharedValue(0);
  const viewportHeight = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
    contentHeight.value = event.contentSize.height;
    viewportHeight.value = event.layoutMeasurement.height;
  });
  const topEdgeStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, list.edgeShowDistance], [0, 1], Extrapolation.CLAMP),
  }));
  const bottomEdgeStyle = useAnimatedStyle(() => {
    const below = contentHeight.value - viewportHeight.value - scrollY.value;
    return { opacity: interpolate(below, [0, list.edgeShowDistance], [0, 1], Extrapolation.CLAMP) };
  });
  const isLaidOut = !hasFooter || footerHeight > 0;
  React.useEffect(() => {
    if (hasScrollIndicator && isLaidOut) scrollRef.current?.flashScrollIndicators();
  }, [hasScrollIndicator, isLaidOut, scrollRef]);
  const handleContentSizeChange = (_width: number, height: number): void => {
    contentHeight.value = height;
    if (isAtEnd) scrollRef.current?.scrollToEnd({ animated: false });
    else if (initialScrollY !== undefined) scrollRef.current?.scrollTo({ y: initialScrollY, animated: false });
    if (isLaidOut) onContentSizeChange?.(height);
  };
  // In a card the nav row takes the card's own edge, solid under its title, where the page's frosted band reads as black.
  const isCardBar = topEdge === "bar" && sheet !== null;
  const fadeHeight = isCardBar ? navBottom + sheetPrimitive.edgeFade.top : insets.top + topFadeExtra;
  return (
    <View ref={isLifted ? undefined : overlayOriginRef} collapsable={false} className="flex-1 bg-background" testID={testID}>
      <View className="flex-1" style={{ marginRight: railWidth }}>
        <Animated.ScrollView
          ref={scrollRef}
          onScroll={onScroll}
          scrollEventThrottle={SCROLL_THROTTLE_MS}
          onLayout={(event): void => {
            viewportHeight.value = event.nativeEvent.layout.height;
          }}
          onContentSizeChange={handleContentSizeChange}
          className="flex-1"
          style={{ marginBottom: foldBottom }}
          contentContainerClassName={contentClassName}
          contentContainerStyle={[
            {
              paddingTop: navBottom + topGap,
              paddingBottom: hasFooter ? (foldBottom > 0 ? 0 : footerHeight) + bottomGap : Math.max(insets.bottom, bottomGap),
            },
            contentStyle,
          ]}
          showsVerticalScrollIndicator={hasScrollIndicator}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets={hasKeyboardInsets}
          contentInsetAdjustmentBehavior="never"
        >
          {children}
        </Animated.ScrollView>
        {bottomFade > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[{ position: "absolute", left: 0, right: 0, top: 0, bottom: foldBottom > 0 ? foldBottom : footerHeight }, bottomEdgeStyle]}
          >
            <ScrollEdgeBlur
              edge="bottom"
              variant="fade"
              height={bottomFade}
              intensity={0}
              fade={{ color: surface, height: bottomFade }}
            />
          </Animated.View>
        ) : null}
        {topEdge === "none" ? null : (
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, topEdgeStyle]}>
            {topEdge === "bar" && !isCardBar ? (
              <ScrollEdgeBlur
                edge="top"
                variant="hard"
                height={navBottom + list.hardEdgeOverhang}
                intensity={componentLayout.scrollEdgeBlur.intensity}
                tint={componentLayout.glassBar.tint[resolved]}
              />
            ) : (
              <ScrollEdgeBlur
                edge="top"
                variant="fade"
                height={fadeHeight}
                intensity={0}
                fade={{ color: surface, height: fadeHeight, solid: isCardBar ? navBottom : 0 }}
              />
            )}
          </Animated.View>
        )}
        {hasFooter ? (
          <View
            className="absolute inset-x-0 bottom-0 bg-background"
            style={{ paddingBottom: insets.bottom }}
            onLayout={(event): void => setFooterHeight(event.nativeEvent.layout.height)}
          >
            {footer}
          </View>
        ) : null}
      </View>
      {hasNav ? <ScrollPageNav leading={navLeading} title={title} trailing={navTrailing} /> : null}
      {layers.overlays}
    </View>
  );
}
