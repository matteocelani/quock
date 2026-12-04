// The design's labeled pill (.q-btn): same shape everywhere, the variant tells actions apart. Neutral fills get a press tint.

import clsx from "clsx";
import { type LucideIcon } from "lucide-react-native";
import React, { useState } from "react";
import { Text, View, type NativeSyntheticEvent, type TextLayoutEventData, type ViewStyle } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { Pressable } from "@/components/ui/Pressable";
import { Spinner } from "@/components/ui/Spinner";
import { useIsLargeText } from "@/lib/hooks/useIsLargeText";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { baseAnimationDurationMs, springEasing } from "@/lib/design/motion";
import { componentLayout, motion, opacity, strokeWidth, timingsNamed } from "@/lib/design/tokens";
import type { DesignColors } from "@/lib/design/tokens";

// primary = .q-btn-primary (one per view) · secondary = .q-btn · destructive = .q-btn-danger (red label, neutral fill) ·
// plain = borderless accent label · card / cardDestructive = the pill on the page's card surface (Sign Out, Forget All).
export type ButtonVariant = "primary" | "secondary" | "destructive" | "plain" | "card" | "cardDestructive";
// md = .q-btn-sm (34), nav = the Save pill of a pushed page's nav row (44), lg = .q-btn (50).
export type ButtonSize = "md" | "nav" | "lg";
export interface ButtonProps {
  children: React.ReactNode;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  // A leading glyph, 6pt before the label, in the label's colour.
  icon?: LucideIcon;
  // A wider side padding than the size's own, where a frame draws one (the chat notice's 28pt Try Again).
  paddingX?: number;
  disabled?: boolean;
  loading?: boolean;
  // While loading, the spinner sits beside this label instead of replacing the whole label, and the pill keeps its colour.
  loadingLabel?: string;
  fullWidth?: boolean;
  className?: string;
  testID?: string;
  accessibilityLabel?: string;
  // Caps how far the label grows with Dynamic Type, for a pill sharing a nav row with a capped title.
  maxFontSizeMultiplier?: number;
}

const B = componentLayout.button;

const SURFACE_CLASSES: Record<ButtonVariant, string> = {
  primary: "bg-primary",
  secondary: "bg-fill-secondary",
  destructive: "bg-fill-secondary",
  plain: "bg-transparent",
  card: "bg-card",
  cardDestructive: "bg-card",
};

const TEXT_CLASSES: Record<ButtonVariant, string> = {
  primary: "text-primary-foreground",
  secondary: "text-label",
  destructive: "text-destructive",
  plain: "text-primary",
  card: "text-label",
  cardDestructive: "text-destructive",
};

const SIZE_HEIGHTS: Record<ButtonSize, number> = { md: B.heightMedium, nav: B.heightNav, lg: B.heightLarge };
const SIZE_PAD_X: Record<ButtonSize, number> = { md: B.mediumPaddingX, nav: B.navPaddingX, lg: B.largePaddingX };
const SIZE_TEXT_CLASSES: Record<ButtonSize, string> = { md: "text-subhead", nav: "text-body", lg: "text-body" };

function inkOf(variant: ButtonVariant, colors: DesignColors): string {
  if (variant === "primary") return colors.primaryForeground;
  if (variant === "destructive" || variant === "cardDestructive") return colors.destructive;
  if (variant === "plain") return colors.primary;
  return colors.label;
}

// design: 00-components.html#Components · Buttons and controls
export function Button({
  children,
  onPress,
  variant = "primary",
  size = "md",
  icon: Icon,
  paddingX,
  disabled = false,
  loading = false,
  loadingLabel,
  fullWidth = false,
  className,
  testID,
  accessibilityLabel,
  maxFontSizeMultiplier,
}: ButtonProps): React.ReactElement {
  const colors = useThemeColors();
  const isLargeText = useIsLargeText();
  // Loading implies non-interactive to prevent double-fires during async work.
  const isDisabled = disabled || loading;
  const isLabelledLoading = loading && loadingLabel !== undefined;
  // A labelled wait keeps the pill at full strength: only a disabled button dims.
  const isDimmed = isLabelledLoading ? disabled : isDisabled;
  const ink = inkOf(variant, colors);
  // Neutral and borderless pills take a soft tint on press: the scale alone is too subtle on a light fill.
  const tintOpacity = useSharedValue(0);
  const [didMountPress, setDidMountPress] = useState<boolean>(false);
  const hasPressTint = variant !== "primary";
  const handlePressIn = (): void => {
    if (!hasPressTint) return;
    setDidMountPress(true);
    tintOpacity.value = withTiming(opacity.pressTintMax, { duration: timingsNamed.press, easing: springEasing });
  };
  const handlePressOut = (): void => {
    if (!hasPressTint) return;
    tintOpacity.value = withTiming(0, { duration: baseAnimationDurationMs, easing: springEasing });
  };
  const tintStyle = useAnimatedStyle(() => ({ opacity: tintOpacity.value }));
  // A long label at accessibility sizes wraps; a full pill around several lines turns into a blob, so the corner
  // stops at half the AX floor (the frames keep a one-line label a full pill).
  const [isMultiLine, setIsMultiLine] = useState<boolean>(false);
  const handleTextLayout = (event: NativeSyntheticEvent<TextLayoutEventData>): void => {
    const next = event.nativeEvent.lines.length > 1;
    if (next !== isMultiLine) setIsMultiLine(next);
  };
  const cornerStyle: ViewStyle | undefined = isMultiLine ? { borderRadius: B.ax.wrapRadius } : undefined;
  // Translucent fills paint ONCE: Pressable repeats className on two nested views, which would double the wash. Tinted
  // variants lock the scale anyway, so their surface sits on a static wrapper; primary keeps it so the press-scale moves it.
  const isWrapped = hasPressTint;
  const isCard = variant === "card" || variant === "cardDestructive";
  const surfaceStyle: ViewStyle | undefined = isCard
    ? { borderWidth: componentLayout.listSection.stroke, borderColor: colors.separator }
    : undefined;
  // A floor, not a height: accessibility sizes grow the pill around the label instead of clipping it.
  // The card outline counts inside the pill's height, as the frames lay it out.
  const borderInset = isCard ? componentLayout.listSection.stroke * 2 : 0;
  const contentStyle: ViewStyle = {
    minHeight: (isLargeText ? Math.max(SIZE_HEIGHTS[size], B.ax.minHeight) : SIZE_HEIGHTS[size]) - borderInset,
    paddingVertical: isLargeText ? B.ax.padY : 0,
    paddingHorizontal: paddingX ?? SIZE_PAD_X[size],
    gap: B.gap,
  };
  const labelText = isLabelledLoading ? loadingLabel : children;
  const label =
    typeof labelText === "string" || typeof labelText === "number" ? (
      <Text
        className={clsx("shrink text-center font-sans font-semibold", TEXT_CLASSES[variant], SIZE_TEXT_CLASSES[size])}
        maxFontSizeMultiplier={maxFontSizeMultiplier}
        onTextLayout={handleTextLayout}
      >
        {labelText}
      </Text>
    ) : (
      labelText
    );
  const button = (
    <Pressable
      onPress={isLabelledLoading ? undefined : onPress}
      disabled={isDimmed}
      haptic={!isLabelledLoading}
      scale={hasPressTint || isLabelledLoading ? 1 : motion.scalePressDefault}
      className={clsx(
        "items-center justify-center flex-row overflow-hidden",
        !isMultiLine && "rounded-full",
        !isWrapped && SURFACE_CLASSES[variant],
        fullWidth && "w-full",
        !isWrapped && className,
      )}
      {...(cornerStyle !== undefined ? { style: cornerStyle } : {})}
      testID={testID}
      accessibilityLabel={accessibilityLabel ?? (typeof labelText === "string" ? labelText : undefined)}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
    >
      {hasPressTint && didMountPress ? (
        <Animated.View pointerEvents="none" className="absolute inset-0 bg-foreground" style={tintStyle} />
      ) : null}
      <View className={clsx("flex-row items-center justify-center", fullWidth && "w-full")} style={contentStyle}>
        {isLabelledLoading ? (
          <>
            <Spinner size={size === "md" ? B.iconMedium : B.spinnerLarge} color={ink} />
            {label}
          </>
        ) : loading ? (
          <Spinner size={size === "md" ? B.iconMedium : B.iconLarge} color={ink} />
        ) : (
          <>
            {Icon ? <Icon size={size === "md" ? B.iconMedium : B.iconLarge} color={ink} strokeWidth={strokeWidth.heavy} /> : null}
            {label}
          </>
        )}
      </View>
    </Pressable>
  );
  if (!isWrapped) return button;
  return (
    <View
      className={clsx("overflow-hidden", !isMultiLine && "rounded-full", SURFACE_CLASSES[variant], fullWidth && "w-full", className)}
      style={[surfaceStyle, cornerStyle]}
    >
      {button}
    </View>
  );
}
