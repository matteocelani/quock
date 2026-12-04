// Entry route. The launch screen (Home's outline, no logo) stays while the sign-in check runs, with a spinner only if it
// runs past 250ms; then Home when signed in or on-device only, Welcome when signed out.

import { Redirect } from "expo-router";
import React from "react";
import { LaunchOutline } from "@/components/onboarding/LaunchOutline";
import { Spinner } from "@/components/ui/Spinner";
import { iconSize, timingsNamed } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { hasCurrentAiConsent, useSettingsStore } from "@/lib/stores/settings.store";
import { useAuthContext } from "@/modules/auth/context/AuthContext";
import { resolveAuthRoute } from "@/modules/auth/lib/authRoute";

// design: 70-system.html#System · checking sign-in
export default function Index(): React.ReactElement {
  const { status } = useAuthContext();
  const colors = useThemeColors();
  const hasConsent = useSettingsStore(hasCurrentAiConsent);
  const isOnDeviceOnly = useSettingsStore((s) => s.isOnDeviceOnly);
  const [shouldShowSpinner, setShouldShowSpinner] = React.useState(false);
  React.useEffect(() => {
    if (status !== "checking") {
      setShouldShowSpinner(false);
      return;
    }
    const timer = setTimeout(() => {
      setShouldShowSpinner(true);
    }, timingsNamed.routeSpinnerDefer);
    return () => clearTimeout(timer);
  }, [status]);
  if (status === "checking") {
    return <LaunchOutline>{shouldShowSpinner ? <Spinner size={iconSize.xl} color={colors.labelSecondary} /> : null}</LaunchOutline>;
  }
  // Consent again (new wording) is the guard's call once Home mounts, so this only chooses between the two doors.
  const target = resolveAuthRoute({
    status,
    isOnLogin: false,
    hasConsent,
    isOnDeviceOnly,
    isOnboardingStarted: false,
  });
  return <Redirect href={target === "stay" ? "/c" : target} />;
}
