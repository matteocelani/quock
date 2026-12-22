// Liquid Glass pill orb. Glass lives ONLY on floating controls over content (AGENTS.md §Surface primitives); solid surfaces never adopt it.
// Where the OS has the material (iOS 26+) it draws it (SystemGlassOrb); below that and on Android, the recipe here: BlurView + tint + specular ring/highlights + press feedback.

import { BlurView } from "expo-blur";
import React, { useCallback, useEffect, useRef } from "react";
import {
  Pressable as RNPressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type ViewStyle,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import type {
  GlassOrbProps,
  GlassVariant,
} from "@/components/ui/glassOrbProps";
import { SystemGlassOrb } from "@/components/ui/SystemGlassOrb";
import { isIOS as isOnIOS } from "@/lib/device/platform";
import { isNativeGlassSupported } from "@/lib/native/NativeGlass";
import { useTheme, useThemeColors } from "@/lib/theme/ThemeContext";
import { glassPressSpring } from "@/lib/design/motion";
import { useGlassPull } from "@/components/ui/useGlassPull";
import {
  boxShadow,
  componentLayout,
  opacity,
  shadow,
} from "@/lib/design/tokens";

export type { GlassOrbProps, GlassVariant };

export function GlassOrb(props: GlassOrbProps): React.ReactElement | null {
  return isNativeGlassSupported ? (
    <SystemGlassOrb {...props} />
  ) : (
    <RecipeGlassOrb {...props} />
  );
}

function RecipeGlassOrb({
  children,
  variant = "regular",
  lift = "floating",
  isInteractive = false,
  isDisabled = false,
  tintColor,
  borderRadius = componentLayout.glassOrb.pillRadius,
  className,
  style,
  onPress,
  accessibilityLabel,
  accessibilityRole,
  accessibilityShowsLargeContentViewer,
  accessibilityLargeContentTitle,
  testID,
}: GlassOrbProps): React.ReactElement {
  const { resolved } = useTheme();
  const themeColors = useThemeColors();
  const resolvedTint =
    tintColor ?? componentLayout.glassOrb.tint[resolved][variant];
  const isIOS = isOnIOS();
  // iOS draws the glass ring + ambient lift via Fabric boxShadow on this unclipped wrapper (outset shadows escape the inner overflow-hidden). Android falls back to the solid recipe — dimezis blur + boxShadow insets misrender there, and elevation needs an opaque base + radius (a transparent view casts nothing).
  const glassRecipe =
    lift === "contained" ? boxShadow.glassContained : boxShadow.glass;
  const shadowStyle: ViewStyle = isIOS
    ? { borderRadius, boxShadow: glassRecipe[resolved].ring }
    : {
        shadowColor: themeColors.shadow,
        shadowOpacity: shadow.orb.opacity,
        shadowRadius: shadow.orb.radius,
        shadowOffset: { width: 0, height: shadow.orb.offsetY },
        elevation: shadow.orb.elevation,
        backgroundColor: themeColors.card,
        borderRadius,
      };
  // Press feedback driven by one shared value so brightness boost + swell stay in sync. The glass grows under the finger,
  // as the system glass does, and a drag pulls it after the finger.
  const pressed = useSharedValue(0);
  const glass = useGlassPull(isInteractive && !isDisabled);
  const handlePressIn = useCallback((): void => {
    pressed.value = withSpring(1, glassPressSpring);
  }, [pressed]);
  const handlePressOut = useCallback((): void => {
    pressed.value = withSpring(0, glassPressSpring);
  }, [pressed]);
  const { held, pullX, pullY, stretchX, stretchY, pressScale } = glass;
  const scaleStyle = useAnimatedStyle(() => {
    const swell =
      1 + Math.max(pressed.value, held.value) * (pressScale.value - 1);
    return {
      transform: [
        { translateX: pullX.value },
        { translateY: pullY.value },
        { scaleX: swell * stretchX.value },
        { scaleY: swell * stretchY.value },
      ],
    };
  });
  // A glass holding its own buttons is lit by the fingers that started on it, which no press of its own tracks. Its own
  // value, so the light never swells the glass.
  const lit = useSharedValue(0);
  const fingers = useRef<ReadonlySet<string>>(new Set());
  // Its own end may never arrive once the glass stops answering, so the light goes out then.
  useEffect(() => {
    if (isInteractive && !isDisabled) return;
    fingers.current = new Set();
    lit.value = withSpring(0, glassPressSpring);
  }, [isInteractive, isDisabled, lit]);
  const brightnessStyle = useAnimatedStyle(() => ({
    opacity: Math.max(pressed.value, lit.value) * opacity.pressBrightnessBoost,
  }));
  const wrapperStyle: ViewStyle = {
    borderRadius,
    overflow: "hidden",
  };
  const dimStyle: ViewStyle = isDisabled ? { opacity: opacity.disabledIcon } : {};
  // Blur + tint + optional press-brightness; pointer-events none so taps reach the wrapper Pressable.
  const stack = (
    <>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <BlurView
          tint={resolved === "dark" ? "dark" : "light"}
          intensity={componentLayout.glassOrb.blurIntensity[variant]}
          {...(isIOS ? {} : { experimentalBlurMethod: "dimezisBlurView" as const })}
          style={StyleSheet.absoluteFill}
        />
      </View>
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: resolvedTint }]}
      />
      {isIOS ? (
        // Inset speculars need their own layer above the tint: Fabric paints inset box-shadows under children, so on the wrapper they would hide behind blur + tint.
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { borderRadius, boxShadow: glassRecipe[resolved].highlight },
          ]}
        />
      ) : null}
      {isInteractive ? (
        <Animated.View
          pointerEvents="none"
          className="bg-white"
          style={[StyleSheet.absoluteFill, brightnessStyle]}
        />
      ) : null}
    </>
  );
  if (isInteractive && onPress !== undefined) {
    return (
      // dimStyle and className both belong on the OUTER wrapper: the disabled fade has to cover the Android opaque base
      // + shadow that live here, and a caller's `flex-1` would flatten the orb to zero height on the inner column node.
      <Animated.View
        ref={glass.ref}
        onLayout={glass.onLayout}
        onTouchStart={glass.onTouchStart}
        onTouchMove={glass.onTouchMove}
        onTouchEnd={glass.onTouchEnd}
        onTouchCancel={glass.onTouchCancel}
        style={[shadowStyle, scaleStyle, dimStyle, style]}
        className={className}
      >
        <RNPressable
          onPress={isDisabled ? undefined : onPress}
          onPressIn={isDisabled ? undefined : handlePressIn}
          onPressOut={isDisabled ? undefined : handlePressOut}
          accessibilityRole={accessibilityRole ?? "button"}
          accessibilityLabel={accessibilityLabel}
          accessibilityState={{ disabled: isDisabled }}
          accessibilityShowsLargeContentViewer={accessibilityShowsLargeContentViewer}
          accessibilityLargeContentTitle={accessibilityLargeContentTitle}
          testID={testID}
          style={wrapperStyle}
        >
          {stack}
          {children}
        </RNPressable>
      </Animated.View>
    );
  }
  // A glass holding its own buttons (the header capsule) has no onPress: it swells from the touches they take, as the system glass does.
  const holdProps = isInteractive
    ? {
        ref: glass.ref,
        onLayout: glass.onLayout,
        onTouchStart: (e: GestureResponderEvent): void => {
          glass.onTouchStart(e);
          if (isDisabled) return;
          const started = e.nativeEvent.changedTouches.map((t) =>
            String(t.identifier),
          );
          fingers.current = new Set([...fingers.current, ...started]);
          lit.value = withSpring(1, glassPressSpring);
        },
        onTouchMove: glass.onTouchMove,
        onTouchEnd: (e: GestureResponderEvent): void => {
          glass.onTouchEnd(e);
          // Only fingers still on the screen count: one that started with it elsewhere ends where this glass never hears.
          const ended = new Set(
            e.nativeEvent.changedTouches.map((t) => String(t.identifier)),
          );
          const down = new Set(
            e.nativeEvent.touches.map((t) => String(t.identifier)),
          );
          fingers.current = new Set(
            [...fingers.current].filter((id) => !ended.has(id) && down.has(id)),
          );
          if (fingers.current.size === 0)
            lit.value = withSpring(0, glassPressSpring);
        },
        onTouchCancel: (): void => {
          glass.onTouchCancel();
          fingers.current = new Set();
          lit.value = withSpring(0, glassPressSpring);
        },
      }
    : {};
  return (
    // Same two-view split as the interactive branch: the outset glass ring dies under overflow:hidden on Fabric, so the clip lives one level in.
    <Animated.View
      {...holdProps}
      style={[shadowStyle, isInteractive ? scaleStyle : null, dimStyle, style]}
      className={className}
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={accessibilityRole}
      accessibilityState={{ disabled: isDisabled }}
      accessibilityShowsLargeContentViewer={accessibilityShowsLargeContentViewer}
      accessibilityLargeContentTitle={accessibilityLargeContentTitle}
    >
      <View style={wrapperStyle}>
        {stack}
        {children}
      </View>
    </Animated.View>
  );
}
