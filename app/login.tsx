// First run: Welcome, then Consent. Consent and sign-in are one step (its button signs in); there is no separate login screen.
// A signed-in account meeting new consent wording, or a later Sign In from the model picker, lands on Consent directly.

import React from "react";
import Animated, { FadeIn } from "react-native-reanimated";
import { ConsentFlow } from "@/components/onboarding/ConsentFlow";
import { WelcomeScreen } from "@/components/onboarding/WelcomeScreen";
import { hasCurrentAiConsent, useSettingsStore } from "@/lib/stores/settings.store";
import { useUIStore } from "@/lib/stores/ui.store";
import { useAuthContext } from "@/modules/auth/context/AuthContext";
import { useConsentSignIn } from "@/modules/auth/hooks/useConsentSignIn";
import { LOGIN_ELEMENT_FADE_MS } from "@/modules/auth/constants";

export default function Login(): React.ReactElement {
  const { status } = useAuthContext();
  const isOnboardingStarted = useUIStore((s) => s.isOnboardingStarted);
  const startOnboarding = useUIStore((s) => s.startOnboarding);
  // Signed out by a 401 with consent still on file: Get Started goes straight to the ollama.com sheet (65-toasts).
  const hasConsent = useSettingsStore(hasCurrentAiConsent);
  const { phase, errorMessage, start } = useConsentSignIn();
  const handleGetStarted = React.useCallback((): void => {
    if (!hasConsent) {
      startOnboarding();
      return;
    }
    if (phase === "opening") return;
    void start();
  }, [hasConsent, phase, start, startOnboarding]);
  // A sign-in that failed (not one cancelled) continues on Consent, whose button tries again.
  React.useEffect(() => {
    if (errorMessage !== null) startOnboarding();
  }, [errorMessage, startOnboarding]);
  if (status === "authenticated" || isOnboardingStarted) {
    return (
      <Animated.View entering={FadeIn.duration(LOGIN_ELEMENT_FADE_MS)} className="flex-1">
        <ConsentFlow />
      </Animated.View>
    );
  }
  return <WelcomeScreen onGetStarted={handleGetStarted} />;
}
