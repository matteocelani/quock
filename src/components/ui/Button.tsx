// The design's labeled pill (.q-btn): same shape everywhere, the variant tells actions apart. Neutral fills get a press tint.

import clsx from "clsx";
import { type LucideIcon } from "lucide-react-native";
import React, { useState } from "react";
import { View, type NativeSyntheticEvent, type TextLayoutEventData, type ViewStyle } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { Pressable } from "@/components/ui/Pressable";
import { ScaledText } from "@/components/ui/ScaledText";
import { Spinner } from "@/components/ui/Spinner";
import type { Size, Tone } from "@/components/ui/vocabulary";
import { useTextScale } from "@/lib/device/textScale";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { baseAnimationDurationMs, springEasing } from "@/lib/design/motion";
import { componentLayout, motion, opacity, strokeWidth, timingsNamed } from "@/lib/design/tokens";
import type { DesignColors } from "@/lib/design/tokens";
import { textScaleCap, type TextScaleCap } from "@/lib/design/tokens/foundation";

// primary = .q-btn-primary (one per view) · secondary = .q-btn · plain = borderless accent label · card = the pill on the
// page's card surface (Sign Out, Forget All). tone="destructive" turns the label red (.q-btn-danger) on secondary, plain and card.
export type ButtonVariant = "primary" | "secondary" | "plain" | "card";
export type ButtonTone = Extract<Tone, "default" | "destructive">;
// sm = .q-btn-sm (34), md = the Save pill of a pushed page's nav row (44), lg = .q-btn (50).
export interface ButtonProps {
  children: React.ReactNode;
  onPress?: () => void;
  variant?: ButtonVariant;
  tone?: ButtonTone;
  size?: Size;
  // A leading glyph, 6pt before the label, in the label's colour.
  icon?: LucideIcon;
  // A wider side padding than the size's own, where a frame draws one (the chat notice's 28pt Try Again).
  paddingX?: number;
  isDisabled?: boolean;
  isLoading?: boolean;
  // While loading, the spinner sits beside this label instead of replacing the whole label, and the pill keeps its colour.
  loadingLabel?: string;
  isFullWidth?: boolean;
  className?: string;
  testID?: string;
  accessibilityLabel?: string;
  // Caps how far the label grows with Dynamic Type, for a pill sharing a nav row with a capped title.
  cap?: TextScaleCap;
}

const B = componentLayout.button;

const SURFACE_CLASSES: Record<ButtonVariant, string> = {
  primary: "bg-primary",
  secondary: "bg-fill-secondary",
  plain: "bg-transparent",
  card: "bg-card",
};

const TEXT_CLASSES: Record<ButtonVariant, string> = {
  primary: "text-primary-foreground",
  secondary: "text-foreground",
  plain: "text-primary",
  card: "text-foreground",
};

const SIZE_HEIGHTS: Record<Size, number> = { sm: B.heightMedium, md: B.heightNav, lg: B.heightLarge };
const SIZE_PAD_X: Record<Size, number> = { sm: B.mediumPaddingX, md: B.navPaddingX, lg: B.largePaddingX };
const SIZE_TEXT_CLASSES: Record<Size, string> = { sm: "text-subhead", md: "text-body", lg: "text-body" };

function inkOf(variant: ButtonVariant, isDestructive: boolean, colors: DesignColors): string {
  if (variant === "primary") return colors.primaryForeground;
  if (isDestructive) return colors.destructive;
  if (variant === "plain") return colors.primary;
  return colors.foreground;
}

// design: 00-components.html#Components · Buttons and controls
export function Button({
  children,
  onPress,
  variant = "primary",
  tone = "default",
  size = "sm",
  icon: Icon,
  paddingX,
  isDisabled: isDisabledProp = false,
  isLoading = false,
  loadingLabel,
  isFullWidth = false,
  className,
  testID,
  accessibilityLabel,
  cap,
}: ButtonProps): React.ReactElement {
  const colors = useThemeColors();
  const isLargeText = useTextScale().isLarge;
  // Loading implies non-interactive to prevent double-fires during async work.
  const isDisabled = isDisabledProp || isLoading;
  const isLabelledLoading = isLoading && loadingLabel !== undefined;
  // A labelled wait keeps the pill at full strength: only a disabled button dims.
  const isDimmed = isLabelledLoading ? isDisabledProp : isDisabled;
  // Primary has no red form: .q-btn-danger is the neutral pill with a red label.
  const isDestructive = tone === "destructive" && variant !== "primary";
  const ink = inkOf(variant, isDestructive, colors);
  // Neutral and borderless pills take a soft tint on press: the scale alone is too subtle on a light fill.
  const tintOpacity = useSharedValue(0);
  const [didMountPress, setDidMountPress] = useState<boolean>(false);
  const hasPressTint = variant !== "primary";
  const handlePressIn = (): void => {
    if (!hasPressTint) return;
    setDidMountPress(true);
    tintOpacity.value = withTiming(opacity.pressTintMax, {
      duration: timingsNamed.press,
      easing: springEasing,
    });
  };
  const handlePressOut = (): void => {
    if (!hasPressTint) return;
    tintOpacity.value = withTiming(0, {
      duration: baseAnimationDurationMs,
      easing: springEasing,
    });
  };
  const tintStyle = useAnimatedStyle(() => ({
    opacity: tintOpacity.value,
  }));
  // A long label at accessibility sizes wraps; a full pill around several lines turns into a blob, so the corner
  // stops at half the AX floor (the frames keep a one-line label a full pill).
  const [isMultiLine, setIsMultiLine] = useState<boolean>(false);
  const handleTextLayout = (event: NativeSyntheticEvent<TextLayoutEventData>): void => {
    const isNextMultiLine = event.nativeEvent.lines.length > 1;
    if (isNextMultiLine !== isMultiLine) setIsMultiLine(isNextMultiLine);
  };
  const cornerStyle: ViewStyle | undefined = isMultiLine ? { borderRadius: B.ax.wrapRadius } : undefined;
  // Translucent fills paint ONCE: Pressable repeats className on two nested views, which would double the wash. Tinted
  // variants lock the scale anyway, so their surface sits on a static wrapper; primary keeps it so the press-scale moves it.
  const isWrapped = hasPressTint;
  const isCard = variant === "card";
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
      <ScaledText
        className={clsx(
          "shrink text-center font-sans font-semibold",
          isDestructive ? "text-destructive" : TEXT_CLASSES[variant],
          SIZE_TEXT_CLASSES[size],
        )}
        maxFontSizeMultiplier={cap !== undefined ? textScaleCap[cap] : undefined}
        onTextLayout={handleTextLayout}
      >
        {labelText}
      </ScaledText>
    ) : (
      labelText
    );
  const button = (
    <Pressable
      onPress={isLabelledLoading ? undefined : onPress}
      isDisabled={isDimmed}
      scale={hasPressTint || isLabelledLoading ? 1 : motion.scalePressDefault}
      className={clsx(
        "items-center justify-center flex-row overflow-hidden",
        !isMultiLine && "rounded-full",
        !isWrapped && SURFACE_CLASSES[variant],
        isFullWidth && "w-full",
        !isWrapped && className,
      )}
      {...(cornerStyle !== undefined ? { style: cornerStyle } : {})}
      testID={testID}
      accessibilityLabel={accessibilityLabel ?? (typeof labelText === "string" ? labelText : undefined)}
      accessibilityState={{ disabled: isDisabled, busy: isLoading }}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
    >
      {hasPressTint && didMountPress ? (
        <Animated.View
          pointerEvents="none"
          // bg-foreground gives a real luminance shift on any variant surface; alpha clamped by opacity.pressTintMax.
          className="absolute inset-0 bg-foreground"
          style={tintStyle}
        />
      ) : null}
      <View className={clsx("flex-row items-center justify-center", isFullWidth && "w-full")} style={contentStyle}>
        {isLabelledLoading ? (
          <>
            <Spinner size={size === "sm" ? B.iconMedium : B.spinnerLarge} color={ink} />
            {label}
          </>
        ) : isLoading ? (
          <Spinner size={size === "sm" ? B.iconMedium : B.iconLarge} color={ink} />
        ) : (
          <>
            {Icon ? <Icon size={size === "sm" ? B.iconMedium : B.iconLarge} color={ink} strokeWidth={strokeWidth.heavy} /> : null}
            {label}
          </>
        )}
      </View>
    </Pressable>
  );
  if (!isWrapped) return button;
  return (
    <View
      className={clsx("overflow-hidden", !isMultiLine && "rounded-full", SURFACE_CLASSES[variant], isFullWidth && "w-full", className)}
      style={[surfaceStyle, cornerStyle]}
    >
      {button}
    </View>
  );
}
