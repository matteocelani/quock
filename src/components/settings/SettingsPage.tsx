// A pushed Settings page: the back orb and centred title float over a scroller. Content moving under the nav meets
// the hard scroll edge (frosted toolbar tint); content still below the fold fades into the page colour.

import { useRouter } from "expo-router";
import React, { type ReactNode, type RefObject } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import { GlassOrb } from "@/components/ui/GlassOrb";
import { ScrollEdgeBlur } from "@/components/layout/ScrollEdgeBlur";
import { useIsLargeText } from "@/lib/hooks/useIsLargeText";
import { useTheme, useThemeColors } from "@/lib/theme/ThemeContext";
import { componentLayout, iconSize, zLayer } from "@/lib/design/tokens";
import { SETTINGS_TITLE_MAX_FONT_SCALE } from "@/modules/settings/constants";

export interface SettingsPageProps {
  title: string;
  children: ReactNode;
  // Trailing end of the nav row: a 44pt balance when absent, or an action such as Save.
  trailing?: ReactNode;
  onBack?: () => void;
  // Absolute layers over the whole display: alerts, action sheets, menus.
  overlays?: ReactNode;
  // Lets the scroller lift its content above the keyboard, for a page that edits text.
  hasKeyboardInsets?: boolean;
  // Opens scrolled to the end, as a frame of the page below the fold is drawn.
  isAtEnd?: boolean;
  // Opens scrolled this far, as a frame drawn mid-page is.
  initialScrollY?: number;
  // The page's root, the space `overlays` are laid out in: anchors are measured against it (`anchorRelativeTo`).
  overlayOriginRef?: RefObject<View | null>;
  testID?: string;
}

export function SettingsPage({
  title,
  children,
  trailing,
  onBack,
  overlays,
  hasKeyboardInsets = false,
  isAtEnd = false,
  initialScrollY,
  overlayOriginRef,
  testID,
}: SettingsPageProps): React.ReactElement {
  const router = useRouter();
  const colors = useThemeColors();
  const { resolved } = useTheme();
  const insets = useSafeAreaInsets();
  const isLargeText = useIsLargeText();
  const header = componentLayout.floatingHeader;
  const list = componentLayout.listSection;
  // The nav row sits right on the safe area, as in the frames (no floating-header gap).
  const navBottom = insets.top + header.orbHeight;
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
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
  const handleContentSizeChange = (_width: number, height: number): void => {
    contentHeight.value = height;
    if (isAtEnd) scrollRef.current?.scrollToEnd({ animated: false });
    else if (initialScrollY !== undefined) scrollRef.current?.scrollTo({ y: initialScrollY, animated: false });
  };
  const handleBack = (): void => {
    if (onBack) onBack();
    else if (router.canGoBack()) router.back();
    else router.replace("/c");
  };
  return (
    <View ref={overlayOriginRef} collapsable={false} className="flex-1 bg-background" testID={testID}>
      <Animated.ScrollView
        ref={scrollRef}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onLayout={(event): void => {
          viewportHeight.value = event.nativeEvent.layout.height;
        }}
        onContentSizeChange={handleContentSizeChange}
        className="flex-1"
        contentContainerStyle={{
          paddingTop: navBottom + list.navGap,
          paddingHorizontal: list.insetX,
          paddingBottom: Math.max(insets.bottom, list.pageBottomPad),
          gap: isLargeText ? list.pageGapLarge : list.pageGap,
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets={hasKeyboardInsets}
        contentInsetAdjustmentBehavior="never"
      >
        {children}
      </Animated.ScrollView>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, bottomEdgeStyle]}>
        <ScrollEdgeBlur
          edge="bottom"
          variant="fade"
          height={list.bottomEdge}
          intensity={componentLayout.scrollEdgeBlur.intensity}
          fade={{ color: colors.background, height: list.bottomEdge }}
        />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, topEdgeStyle]}>
        <ScrollEdgeBlur
          edge="top"
          variant="hard"
          height={navBottom + list.hardEdgeOverhang}
          intensity={componentLayout.scrollEdgeBlur.intensity}
          tint={componentLayout.glassBar.tint[resolved]}
        />
      </Animated.View>
      <View
        pointerEvents="box-none"
        className="absolute flex-row items-center justify-between"
        style={{
          top: insets.top,
          left: header.sidePad,
          right: header.sidePad,
          height: header.orbHeight,
          zIndex: zLayer.header,
        }}
      >
        <GlassOrb
          variant="regular"
          isInteractive
          onPress={handleBack}
          borderRadius={999}
          accessibilityLabel="Back"
          testID="settings-back"
        >
          <View
            className="items-center justify-center"
            style={{ width: header.orbHeight, height: header.orbHeight }}
          >
            <ChevronLeft size={iconSize["2xl"]} color={colors.foreground} strokeWidth={2} />
          </View>
        </GlassOrb>
        <Text
          className="font-sans font-semibold text-headline text-foreground"
          maxFontSizeMultiplier={SETTINGS_TITLE_MAX_FONT_SCALE}
          numberOfLines={1}
          accessibilityRole="header"
        >
          {title}
        </Text>
        <View className="items-end justify-center" style={{ minWidth: header.orbHeight, height: header.orbHeight }}>
          {trailing}
        </View>
      </View>
      {overlays}
    </View>
  );
}
