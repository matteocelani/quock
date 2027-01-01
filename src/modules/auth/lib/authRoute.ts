// Where the app should be for a given sign-in state: the one rule the route guard and the entry route both follow.

import type { AuthStatus } from "@/modules/auth/context/AuthContext";

export interface AuthRouteInput {
  status: AuthStatus;
  isOnLogin: boolean;
  // Consent to the current wording was recorded.
  hasConsent: boolean;
  // The person chose Use On-Device Only and has not signed in since.
  isOnDeviceOnly: boolean;
  // Consent was opened on purpose (Get Started, or Sign In from the model picker).
  isOnboardingStarted: boolean;
  // The Mac app works without an account, so only the answer to Consent holds it back, never a sign-in.
  isMac?: boolean;
  // The Mac's first page was opened again on purpose ("Set Up…"); the page itself leaves, whatever was decided before.
  isSetupOpen?: boolean;
}

// The /login step that shows Consent: Welcome's Get Started, or a later Sign In, opens it.
export const CONSENT_STEP = "consent";
// The /login step that opens the Mac's first page again, for someone who already answered Consent.
export const SETUP_STEP = "setup";

export type AuthRouteTarget = "stay" | "/login" | "/c";

export function resolveAuthRoute(input: AuthRouteInput): AuthRouteTarget {
  const { status, isOnLogin, hasConsent, isOnDeviceOnly, isOnboardingStarted } =
    input;
  if (input.isMac === true) {
    const isDecided = hasConsent || isOnDeviceOnly;
    if (!isOnLogin) return isDecided ? "stay" : "/login";
    if (input.isSetupOpen === true) return "stay";
    return (isOnboardingStarted ? hasConsent : isDecided) ? "/c" : "stay";
  }
  if (status === "checking") return "stay";
  if (status === "authenticated") {
    // New consent wording: the signed-in account meets Consent again before anything else.
    if (!hasConsent) return isOnLogin ? "stay" : "/login";
    return isOnLogin ? "/c" : "stay";
  }
  if (isOnDeviceOnly) {
    // Signing in later runs the same Consent from /login; otherwise a local session belongs on Home.
    return isOnLogin && !isOnboardingStarted ? "/c" : "stay";
  }
  return isOnLogin ? "stay" : "/login";
}
