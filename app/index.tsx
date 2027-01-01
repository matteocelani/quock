// Entry route. A known account goes Home at once; without one the launch screen (Home's outline) stays while the sign-in
// check runs, with a spinner past 450ms, then Home when signed in or on-device only, Welcome when signed out.

import { Redirect } from "expo-router";
import React from "react";
import { LaunchOutline } from "@/components/layout/LaunchOutline";
import { DeferredSpinner } from "@/components/patterns/DeferredSpinner";
import { isMac } from "@/lib/device/idiom";
import { hasCurrentAiConsent, useSettingsStore } from "@/lib/stores/settings.store";
import { useAuthContext } from "@/modules/auth/context/AuthContext";
import { resolveAuthRoute } from "@/modules/auth/lib/authRoute";

// design: 70-system.html#System · checking sign-in
export default function Index(): React.ReactElement {
  const { status } = useAuthContext();
  const hasConsent = useSettingsStore(hasCurrentAiConsent);
  const isOnDeviceOnly = useSettingsStore((s) => s.isOnDeviceOnly);
  const isOnMac = isMac();
  if (status === "checking" && !isOnMac) {
    return (
      <LaunchOutline>
        <DeferredSpinner />
      </LaunchOutline>
    );
  }
  // Consent again (new wording) is the guard's call once Home mounts, so this only chooses between the two doors.
  const target = resolveAuthRoute({
    status,
    isOnLogin: false,
    hasConsent,
    isOnDeviceOnly,
    isOnboardingStarted: false,
    isMac: isOnMac,
  });
  // The outline stays under the redirect, or the screen is empty until the next one has mounted.
  return (
    <>
      <LaunchOutline />
      <Redirect href={target === "stay" ? "/c" : target} />
    </>
  );
}
