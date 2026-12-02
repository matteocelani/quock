// A pushed Settings page: the back orb and centred title float over a scroller, whose content fades under them.

import { useRouter } from "expo-router";
import React, { useRef, type ReactNode } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import { GlassOrb } from "@/components/ui/GlassOrb";
import { ScrollEdgeBlur } from "@/components/ui/ScrollEdgeBlur";
import { useIsLargeText } from "@/lib/hooks/useIsLargeText";
import { useThemeColors } from "@/lib/theme/ThemeContext";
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
  testID,
}: SettingsPageProps): React.ReactElement {
  const router = useRouter();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const isLargeText = useIsLargeText();
  const header = componentLayout.floatingHeader;
  const list = componentLayout.listSection;
  const navBottom = insets.top + header.topGap + header.orbHeight;
  const scrollRef = useRef<ScrollView>(null);
  const handleBack = (): void => {
    if (onBack) onBack();
    else if (router.canGoBack()) router.back();
    else router.replace("/c");
  };
  return (
    <View className="flex-1 bg-background" testID={testID}>
      <ScrollView
        ref={scrollRef}
        onContentSizeChange={isAtEnd ? (): void => scrollRef.current?.scrollToEnd({ animated: false }) : undefined}
        className="flex-1"
        contentContainerStyle={{
          paddingTop: navBottom + list.navGap,
          paddingHorizontal: list.insetX,
          paddingBottom: insets.bottom + list.pageBottomPad,
          gap: isLargeText ? list.pageGapLarge : list.pageGap,
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets={hasKeyboardInsets}
        contentInsetAdjustmentBehavior="never"
      >
        {children}
      </ScrollView>
      <ScrollEdgeBlur edge="top" height={navBottom} intensity={componentLayout.scrollEdgeBlur.intensity} />
      <ScrollEdgeBlur
        edge="bottom"
        height={insets.bottom + list.bottomEdge}
        intensity={componentLayout.scrollEdgeBlur.intensity}
      />
      <View
        pointerEvents="box-none"
        className="absolute flex-row items-center justify-between"
        style={{
          top: insets.top + header.topGap,
          left: header.sidePad,
          right: header.sidePad,
          height: header.orbHeight,
          zIndex: zLayer.header,
        }}
      >
        <GlassOrb
          variant="regular"
          interactive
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
