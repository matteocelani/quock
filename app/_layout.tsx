// Root layout provider tree. DbProvider's fallback takes over the native splash the moment SQLite opens, drawing Home's outline on a theme canvas so the cut to the app is instant.

import "../global.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import React from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { QUERY_STALE_TIME_MS } from "@/lib/constants/magic-numbers";
import { ApiProvider } from "@/lib/contexts/ApiContext";
import { AuthProvider, useAuthContext } from "@/modules/auth/context/AuthContext";
import { DbProvider } from "@/lib/contexts/DbContext";
import { DeviceProvider } from "@/lib/device/DeviceProvider";
import { LOCAL_ACCOUNT_ID } from "@/lib/db/types";
import { hasCurrentAiConsent, useSettingsStore } from "@/lib/stores/settings.store";
import { useUIStore } from "@/lib/stores/ui.store";
import { useAdoptLocalChats } from "@/modules/auth/hooks/useAdoptLocalChats";
import { resolveAuthRoute } from "@/modules/auth/lib/authRoute";
import { ToastViewport } from "@/components/layout/ToastViewport";
import { StorageErrorScreen } from "@/components/system/StorageErrorScreen";
import { LaunchOutline } from "@/components/onboarding/LaunchOutline";
import {
  ThemeProvider,
  useTheme,
  useThemeColors,
} from "@/lib/theme/ThemeContext";

// Dev builds only: a release build folds `__DEV__` to false before Metro collects requires, so the previews never ship.
/* eslint-disable @typescript-eslint/no-require-imports */
const PREVIEW: string = __DEV__
  ? (require("@/components/dev/current") as typeof import("@/components/dev/current")).PREVIEW
  : "";
const PreviewHost: React.ComponentType | null = __DEV__
  ? (require("@/components/dev/PreviewHost") as typeof import("@/components/dev/PreviewHost")).PreviewHost
  : null;
/* eslint-enable @typescript-eslint/no-require-imports */

// Hold the OS splash until <SplashOutline> mounts and dismisses it, so there's no flash between the native canvas and our JS splash.
SplashScreen.preventAutoHideAsync().catch((err: unknown) => {
  console.warn("SplashScreen.preventAutoHideAsync failed", err);
});
// `networkMode: "always"` lets queries run offline since the local repos serve cached data.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      networkMode: "always",
      staleTime: QUERY_STALE_TIME_MS,
    },
    mutations: {
      networkMode: "always",
    },
  },
});
// DbProvider's fallback while SQLite opens: Home's outline, no logo, and it dismisses the native splash so the cut stays instant.
function SplashOutline(): React.ReactElement {
  React.useEffect(() => {
    SplashScreen.hideAsync().catch((err: unknown) => {
      console.warn("SplashScreen.hideAsync failed", err);
    });
  }, []);
  return <LaunchOutline />;
}
// Keeps the app on the right side of sign-in: Welcome until there is an account or an on-device choice, Consent again when its wording changed, Home once in.
function AuthRouteGuard(): null {
  const { status } = useAuthContext();
  const hasConsent = useSettingsStore(hasCurrentAiConsent);
  const isOnDeviceOnly = useSettingsStore((s) => s.isOnDeviceOnly);
  const setOnDeviceOnly = useSettingsStore((s) => s.setOnDeviceOnly);
  const isOnboardingStarted = useUIStore((s) => s.isOnboardingStarted);
  const endOnboarding = useUIStore((s) => s.endOnboarding);
  const router = useRouter();
  const segments = useSegments();
  useAdoptLocalChats();
  React.useEffect(() => {
    // An account replaces the on-device choice; signing out later returns to Welcome, not to a local session.
    if (status === "authenticated" && isOnDeviceOnly) setOnDeviceOnly(false);
  }, [status, isOnDeviceOnly, setOnDeviceOnly]);
  React.useEffect(() => {
    // A previewed frame owns the screen; the guard must not navigate away from it.
    if (PREVIEW !== "") return;
    const target = resolveAuthRoute({
      status,
      isOnLogin: segments[0] === "login",
      hasConsent,
      isOnDeviceOnly,
      isOnboardingStarted,
    });
    if (target === "stay") return;
    if (target === "/c") endOnboarding();
    router.replace(target);
  }, [
    status,
    segments,
    hasConsent,
    isOnDeviceOnly,
    isOnboardingStarted,
    router,
    endOnboarding,
  ]);
  return null;
}

// Drives the OS chrome from the resolved theme: light status-bar glyphs + black Android window in dark mode (dark glyphs were invisible on the black canvas, and a static light window flashed). Rendered inside <ThemeProvider> so it sees the resolved theme and re-applies on theme change.
function SystemChrome(): React.ReactElement {
  const { resolved } = useTheme();
  const colors = useThemeColors();
  React.useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.background).catch((err: unknown) => {
      console.warn("SystemUI.setBackgroundColorAsync failed", err);
    });
  }, [colors.background]);
  return <StatusBar style={resolved === "dark" ? "light" : "dark"} />;
}

// Reads the signed-in account id inside AuthProvider and hands it to DbProvider, so the chat repository scopes every query to the current account — one device's accounts never see each other's local chats.
function ScopedDbProvider({
  children,
}: {
  children: React.ReactNode;
}): React.ReactElement {
  const { user } = useAuthContext();
  return (
    <DbProvider
      userId={user?.id ?? LOCAL_ACCOUNT_ID}
      fallback={<SplashOutline />}
      errorFallback={(_error, retry): React.ReactElement => (
        <ThemeProvider>
          <StorageErrorScreen onRetry={retry} />
        </ThemeProvider>
      )}
    >
      {children}
    </DbProvider>
  );
}

// design: 70-system.html#System · behaviour spec
// The behaviour board lives across the app: Pressable's haptics, useReplyAnnouncements, the Reduce Motion fades, the
// composer's keyboard return and the composer-intake key commands.
export default function RootLayout(): React.ReactElement {
  // Order matters: Auth above Db (signed-in state ready before SQLite), Theme inside Db so its CSS vars wrap the app; the SplashOutline fallback resolves theme on its own while Db opens.
  return (
    <GestureHandlerRootView className="flex-1">
      <SafeAreaProvider>
        <DeviceProvider>
          <KeyboardProvider>
            <QueryClientProvider client={queryClient}>
              <ApiProvider>
                <AuthProvider>
                  <ScopedDbProvider>
                    <ThemeProvider>
                      <AuthRouteGuard />
                      {PreviewHost !== null && PREVIEW !== "" ? (
                        <PreviewHost />
                      ) : (
                        <Stack screenOptions={{ headerShown: false }} />
                      )}
                      <ToastViewport />
                      <SystemChrome />
                    </ThemeProvider>
                  </ScopedDbProvider>
                </AuthProvider>
              </ApiProvider>
            </QueryClientProvider>
          </KeyboardProvider>
        </DeviceProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
