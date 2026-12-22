// Welcome: the bear settles into its tile with the signature light behind it, one headline, one action. No legal or version
// text here (Consent and About carry them), and "private" is never claimed for the cloud.

import React from "react";
import Animated, {
  FadeIn,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useDevice } from "@/lib/device/DeviceProvider";
import { deviceNoun } from "@/lib/device/idiom";
import { OnboardingPage } from "@/components/layout/OnboardingPage";
import QuockSvg from "@/assets/icons/Quock.svg";
import { SERIF_ITALIC } from "@/components/onboarding/serif";
import { Button } from "@/components/ui/Button";
import { SignatureAura } from "@/components/ui/SignatureAura";
import { Text } from "@/components/ui/Text";
import { Tile } from "@/components/ui/Tile";
import { springEasing, surfaceSpring } from "@/lib/design/motion";
import { componentLayout } from "@/lib/design/tokens";
import { useIsLargeText } from "@/lib/hooks/useIsLargeText";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import {
  LOGIN_ELEMENT_FADE_MS,
  LOGIN_ELEMENT_TRANSLATE_Y,
  LOGIN_LOGO_SCALE_FROM,
  LOGIN_STAGGER_BUTTON_DELAY_MS,
  LOGIN_STAGGER_TITLE_DELAY_MS,
} from "@/modules/auth/constants";

const W = componentLayout.welcome;
const BEAR = componentLayout.tile.lg.bear;
const HEADLINE_TRACKING = { letterSpacing: W.headlineTracking };

export interface WelcomeScreenProps {
  onGetStarted: () => void;
}

// design: 05-onboarding.html#Onboarding · welcome
export function WelcomeScreen({ onGetStarted }: WelcomeScreenProps): React.ReactElement {
  const colors = useThemeColors();
  const { insets } = useDevice();
  const isReduced = useReducedMotion();
  const isLargeText = useIsLargeText();
  const tileOpacity = useSharedValue(0);
  const bearScale = useSharedValue(isReduced ? 1 : LOGIN_LOGO_SCALE_FROM);
  const headlineProgress = useSharedValue(0);
  const buttonProgress = useSharedValue(0);
  const rise = useSharedValue(isReduced ? 0 : LOGIN_ELEMENT_TRANSLATE_Y);
  React.useEffect(() => {
    rise.value = isReduced ? 0 : LOGIN_ELEMENT_TRANSLATE_Y;
  }, [isReduced, rise]);
  React.useEffect(() => {
    // The fades run through Reduce Motion: they are what stands in for the rise.
    const fade = { duration: LOGIN_ELEMENT_FADE_MS, easing: springEasing, reduceMotion: ReduceMotion.Never };
    tileOpacity.value = withTiming(1, fade);
    bearScale.value = withSpring(1, surfaceSpring);
    // Headline, then the button 80ms later; Reduce Motion keeps the fades and drops the rise.
    headlineProgress.value = withDelay(LOGIN_STAGGER_TITLE_DELAY_MS, withTiming(1, fade), ReduceMotion.Never);
    buttonProgress.value = withDelay(LOGIN_STAGGER_BUTTON_DELAY_MS, withTiming(1, fade), ReduceMotion.Never);
  }, [tileOpacity, bearScale, headlineProgress, buttonProgress]);
  const tileStyle = useAnimatedStyle(() => ({ opacity: tileOpacity.value }));
  const bearStyle = useAnimatedStyle(() => ({ transform: [{ scale: bearScale.value }] }));
  const headlineStyle = useAnimatedStyle(() => ({
    opacity: headlineProgress.value,
    transform: [{ translateY: (1 - headlineProgress.value) * rise.value }],
  }));
  const buttonStyle = useAnimatedStyle(() => ({
    opacity: buttonProgress.value,
    transform: [{ translateY: (1 - buttonProgress.value) * rise.value }],
  }));
  return (
    <Animated.View entering={FadeIn.duration(LOGIN_ELEMENT_FADE_MS)} className="flex-1 bg-background">
      {/* The hero stays centred where it fits and scrolls above the pinned button where large text does not. */}
      <OnboardingPage
        inset={W.sidePad}
        hasScrollIndicator={isLargeText}
        bottomGap={W.heroGap}
        contentStyle={{
          flexGrow: 1,
          alignItems: "center",
          justifyContent: "center",
          gap: W.heroGap,
          paddingHorizontal: W.sidePad,
          ...(isLargeText ? {} : { paddingTop: 0, paddingBottom: W.heroLift }),
        }}
        footer={
          <Animated.View
            className="bg-background"
            style={[buttonStyle, { paddingHorizontal: W.sidePad, paddingBottom: insets.bottom + W.buttonLift }]}
          >
            <Button variant="primary" size="lg" isFullWidth onPress={onGetStarted} testID="welcome-get-started">
              Get Started
            </Button>
          </Animated.View>
        }
      >
        <Animated.View style={tileStyle} className="items-center justify-center">
          <SignatureAura />
          <Tile>
            <Animated.View style={bearStyle}>
              <QuockSvg width={BEAR} height={BEAR} color={colors.foreground} accessibilityLabel="Quock" />
            </Animated.View>
          </Tile>
        </Animated.View>
        <Animated.View style={headlineStyle} className="items-center" accessible accessibilityRole="header">
          <Text variant="largeTitle" weight="bold" cap="largeTitle" className="text-center" style={HEADLINE_TRACKING}>
            Your AI,
          </Text>
          <Text variant="largeTitle" tone="muted" cap="largeTitle" className="text-center" style={HEADLINE_TRACKING}>
            on Ollama Cloud
          </Text>
          <Text variant="largeTitle" tone="muted" cap="largeTitle" className="text-center" style={HEADLINE_TRACKING}>
            {"or on "}
            <Text style={SERIF_ITALIC}>{`this ${deviceNoun()}.`}</Text>
          </Text>
        </Animated.View>
      </OnboardingPage>
    </Animated.View>
  );
}
