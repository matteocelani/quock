// Welcome: the bear settles into its tile with the signature light behind it, one headline, one action. No legal or version
// text here (Consent and About carry them), and "private" is never claimed for the cloud.

import React from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import QuockSvg from "@/assets/icons/Quock.svg";
import { SERIF_ITALIC } from "@/components/onboarding/serif";
import { Button } from "@/components/ui/Button";
import { SignatureAura } from "@/components/ui/SignatureAura";
import { springEasing, surfaceSpring } from "@/lib/design/motion";
import { componentLayout } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import {
  LOGIN_ELEMENT_FADE_MS,
  LOGIN_ELEMENT_TRANSLATE_Y,
  LOGIN_LOGO_SCALE_FROM,
  LOGIN_STAGGER_BUTTON_DELAY_MS,
  LOGIN_STAGGER_TITLE_DELAY_MS,
} from "@/modules/auth/constants";
import { DEVICE_NOUN } from "@/modules/models/lib/localModels";

const E = componentLayout.emptyState;
const W = componentLayout.welcome;

export interface WelcomeScreenProps {
  onGetStarted: () => void;
}

export function WelcomeScreen({ onGetStarted }: WelcomeScreenProps): React.ReactElement {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const isReduced = useReducedMotion();
  const tileOpacity = useSharedValue(0);
  const tileScale = useSharedValue(isReduced ? 1 : LOGIN_LOGO_SCALE_FROM);
  const headlineProgress = useSharedValue(0);
  const buttonProgress = useSharedValue(0);
  React.useEffect(() => {
    const fade = { duration: LOGIN_ELEMENT_FADE_MS, easing: springEasing };
    tileOpacity.value = withTiming(1, fade);
    tileScale.value = withSpring(1, surfaceSpring);
    // Headline, then the button 80ms later; Reduce Motion keeps the fades and drops the rise.
    headlineProgress.value = withDelay(LOGIN_STAGGER_TITLE_DELAY_MS, withTiming(1, fade));
    buttonProgress.value = withDelay(LOGIN_STAGGER_BUTTON_DELAY_MS, withTiming(1, fade));
  }, [tileOpacity, tileScale, headlineProgress, buttonProgress]);
  const rise = isReduced ? 0 : LOGIN_ELEMENT_TRANSLATE_Y;
  const tileStyle = useAnimatedStyle(() => ({
    opacity: tileOpacity.value,
    transform: [{ scale: tileScale.value }],
  }));
  const headlineStyle = useAnimatedStyle(() => ({
    opacity: headlineProgress.value,
    transform: [{ translateY: (1 - headlineProgress.value) * rise }],
  }));
  const buttonStyle = useAnimatedStyle(() => ({
    opacity: buttonProgress.value,
    transform: [{ translateY: (1 - buttonProgress.value) * rise }],
  }));
  return (
    <Animated.View entering={FadeIn.duration(LOGIN_ELEMENT_FADE_MS)} className="flex-1 bg-background">
      <View className="flex-1 items-center justify-center" style={{ paddingBottom: W.heroLift, gap: W.heroGap }}>
        <Animated.View style={tileStyle} className="items-center justify-center">
          <SignatureAura />
          <View
            className="items-center justify-center bg-surface-raised-card"
            style={{
              width: E.tileSize,
              height: E.tileSize,
              borderRadius: E.tileRadius,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: colors.separator,
            }}
          >
            <QuockSvg width={E.bearSize} height={E.bearSize} color={colors.foreground} accessibilityLabel="Quock" />
          </View>
        </Animated.View>
        <Animated.View style={headlineStyle} className="items-center" accessible accessibilityRole="header">
          <Text className="font-sans font-bold text-foreground text-center" style={W.headline}>
            Your AI,
          </Text>
          <Text className="font-sans text-label-secondary text-center" style={W.headline}>
            on Ollama Cloud
          </Text>
          <Text className="font-sans text-label-secondary text-center" style={W.headline}>
            {"or on "}
            <Text style={SERIF_ITALIC}>{`this ${DEVICE_NOUN}.`}</Text>
          </Text>
        </Animated.View>
      </View>
      <Animated.View
        style={[buttonStyle, { position: "absolute", left: W.sidePad, right: W.sidePad, bottom: insets.bottom + W.buttonLift }]}
      >
        <Button variant="primary" size="lg" fullWidth onPress={onGetStarted} testID="welcome-get-started">
          Get Started
        </Button>
      </Animated.View>
    </Animated.View>
  );
}
