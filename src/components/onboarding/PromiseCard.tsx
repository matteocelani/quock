// One Consent promise: a tinted icon, a title, one plain sentence and, when there is more to say, a Details row that
// opens the full sentence inline. Memory carries its switch instead. At AX sizes the icon moves above the text.

import React from "react";
import { Text, View } from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import ArrowUpRight from "lucide-react-native/icons/arrow-up-right";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { type LucideIcon } from "lucide-react-native";
import { Pressable } from "@/components/ui/Pressable";
import { withAlpha } from "@/lib/design/color";
import { springEasing } from "@/lib/design/motion";
import {
  componentLayout,
  iconSize,
  opacity,
  strokeWidth,
  timingsNamed,
} from "@/lib/design/tokens";
import type { ConsentScale } from "@/components/onboarding/useConsentScale";
import type { PromiseDetails } from "@/components/onboarding/consentCopy";
import { useThemeColors } from "@/lib/theme/ThemeContext";

const L = componentLayout.consent;
const AX = L.ax;

export interface PromiseCardProps {
  icon: LucideIcon;
  tone: string;
  title: string;
  summary: string;
  scale: ConsentScale;
  details?: PromiseDetails;
  isOpen?: boolean;
  onToggle?: () => void;
  onOpenLink?: () => void;
  // Memory's switch, beside the title.
  trailing?: React.ReactNode;
  testID?: string;
}

// design: 05-onboarding.html#Onboarding · AI consent, details open
export function PromiseCard({
  icon: Icon,
  tone,
  title,
  summary,
  scale,
  details,
  isOpen = false,
  onToggle,
  onOpenLink,
  trailing,
  testID,
}: PromiseCardProps): React.ReactElement {
  const colors = useThemeColors();
  const isReduced = useReducedMotion();
  const turn = useSharedValue(isOpen ? 1 : 0);
  React.useEffect(() => {
    turn.value = withTiming(isOpen ? 1 : 0, {
      duration: isReduced ? 0 : timingsNamed.focus,
      easing: springEasing,
    });
  }, [isOpen, isReduced, turn]);
  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${turn.value * 90}deg` }],
  }));
  const isStacked = scale.isStacked;
  const box = isStacked ? scale.px(AX.iconBox) : L.iconBox;
  const glyph = isStacked ? scale.px(AX.iconGlyph) : iconSize["2xl"];
  const iconView = (
    <View
      className="items-center justify-center"
      style={{
        width: box,
        height: box,
        borderRadius: isStacked ? scale.px(AX.iconRadius) : L.iconRadius,
        backgroundColor: withAlpha(tone, opacity.promiseWash),
      }}
    >
      <Icon size={glyph} color={tone} strokeWidth={strokeWidth.bold} />
    </View>
  );
  const titleView = (
    <Text
      allowFontScaling={!isStacked}
      className="flex-1 font-sans font-semibold text-headline text-foreground"
      style={[
        scale.fit(AX.title),
        trailing !== undefined && !isStacked ? { paddingTop: L.titleSwitchPad } : null,
      ]}
    >
      {title}
    </Text>
  );
  const summaryView = (
    <Text
      allowFontScaling={!isStacked}
      className="font-sans text-subhead text-label-secondary"
      style={scale.fit(AX.summary)}
    >
      {summary}
    </Text>
  );
  const detailsRow =
    details !== undefined ? (
      <Pressable
        onPress={onToggle}
        accessibilityLabel={`Details, ${title}`}
        accessibilityState={{ expanded: isOpen }}
        hasHaptic={false}
        className="self-start"
        testID={testID !== undefined ? `${testID}-details` : undefined}
      >
        <View
          className="flex-row items-center"
          style={{ gap: isStacked ? AX.detailsGap : L.detailsGap, marginTop: isStacked ? 0 : L.detailsTop }}
        >
          <Text
            allowFontScaling={!isStacked}
            className="font-sans font-semibold text-footnote text-foreground"
            style={scale.fit(AX.details)}
          >
            Details
          </Text>
          <Animated.View style={chevronStyle}>
            <ChevronRight
              size={isStacked ? scale.px(AX.chevron) : iconSize.sm}
              color={colors.labelSecondary}
              strokeWidth={strokeWidth.max}
            />
          </Animated.View>
        </View>
      </Pressable>
    ) : null;
  const panel =
    details !== undefined && isOpen ? (
      // The card's own layout transition moves its clipped bottom edge, so the panel is uncovered rather than faded in.
      <Animated.View
        entering={isReduced ? FadeIn.duration(timingsNamed.focus) : undefined}
        exiting={FadeOut.duration(timingsNamed.focus)}
        className="bg-background"
        style={{
          marginHorizontal: L.panelMargin,
          marginBottom: L.panelMargin,
          padding: L.panelPad,
          borderRadius: L.panelRadius,
          gap: L.panelGap,
        }}
        testID={testID !== undefined ? `${testID}-panel` : undefined}
      >
        <Text
          allowFontScaling={!isStacked}
          className="font-sans text-subhead text-foreground"
          style={scale.fit(AX.summary)}
        >
          {details.body}
        </Text>
        {details.link !== undefined ? (
          <Pressable
            onPress={onOpenLink}
            accessibilityRole="link"
            hasHaptic={false}
            className="self-start"
          >
            <View className="flex-row items-center" style={{ gap: L.linkGap }}>
              <Text
                allowFontScaling={!isStacked}
                className="font-sans font-semibold text-subhead text-primary"
                style={scale.fit(AX.summary)}
              >
                {details.link.label}
              </Text>
              <ArrowUpRight
                size={isStacked ? scale.px(AX.chevron) : L.linkIcon}
                color={colors.primary}
                strokeWidth={strokeWidth.max}
              />
            </View>
          </Pressable>
        ) : null}
      </Animated.View>
    ) : null;
  return (
    <Animated.View
      layout={isReduced ? undefined : LinearTransition.duration(timingsNamed.sheetSlide)}
      className="bg-card overflow-hidden"
      style={{
        borderRadius: L.cardRadius,
        borderWidth: componentLayout.listSection.stroke,
        borderColor: colors.separator,
      }}
      testID={testID}
    >
      {isStacked ? (
        <View style={{ padding: scale.px(AX.cardPad), gap: scale.px(AX.cardGap) }}>
          {iconView}
          <View className="flex-row items-start" style={{ gap: L.titleGap }}>
            {titleView}
            {trailing}
          </View>
          {summaryView}
          {detailsRow}
        </View>
      ) : (
        <View
          className="flex-row items-start"
          style={{
            paddingTop: L.cardPadY,
            paddingBottom: L.cardPadBottom,
            paddingLeft: L.cardPadLeft,
            paddingRight: L.cardPadRight,
            gap: L.cardGap,
          }}
        >
          {iconView}
          <View className="flex-1" style={{ gap: L.textGap }}>
            <View className="flex-row items-start" style={{ gap: L.titleGap }}>
              {titleView}
              {trailing}
            </View>
            {summaryView}
            {detailsRow}
          </View>
        </View>
      )}
      {panel}
    </Animated.View>
  );
}
