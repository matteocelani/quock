// Root layout provider tree. DbProvider's fallback takes over the native splash the moment SQLite opens, drawing Home's outline on a theme canvas so the cut to the app is instant.

import "../global.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack, useGlobalSearchParams, useRouter, useSegments } from "expo-router";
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
import { isMac } from "@/lib/device/idiom";
import { LOCAL_ACCOUNT_ID } from "@/lib/db/types";
import { useWatchOllama } from "@/lib/ollama/useOllamaConnection";
import { hasCurrentAiConsent, useSettingsStore } from "@/lib/stores/settings.store";
import { useIsSidebarOver, useShellStore } from "@/lib/stores/shell.store";
import { useToastStore } from "@/lib/stores/toast.store";
import { WindowStoresProvider } from "@/lib/stores/windowStores";
import { useAdoptLocalChats } from "@/modules/auth/hooks/useAdoptLocalChats";
import { useStopRepliesOnSignOut } from "@/modules/chat/hooks/useStopRepliesOnSignOut";
import { CONSENT_STEP, resolveAuthRoute } from "@/modules/auth/lib/authRoute";
import { ChatOverlays } from "@/components/chat/ChatOverlays";
import { FormSheetRouteProvider, useHeldFormSheetRoute, useIsFormSheetRoute } from "@/components/layout/formSheetRoute";
import { OverlayHost } from "@/components/layout/OverlayHost";
import type { WindowToasts } from "@/components/layout/ToastViewport";
import { StorageErrorScreen } from "@/components/system/StorageErrorScreen";
import { LaunchOutline } from "@/components/layout/LaunchOutline";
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
  const { status, accountId } = useAuthContext();
  const hasConsent = useSettingsStore(hasCurrentAiConsent);
  const isOnDeviceOnly = useSettingsStore((s) => s.isOnDeviceOnly);
  const setOnDeviceOnly = useSettingsStore((s) => s.setOnDeviceOnly);
  const router = useRouter();
  const segments = useSegments();
  const { step } = useGlobalSearchParams<{ step?: string }>();
  const isOnLogin = segments[0] === "login";
  // Consent opened on purpose is a step of /login, so leaving the route ends it.
  const isOnboardingStarted = isOnLogin && step === CONSENT_STEP;
  useAdoptLocalChats();
  useWatchOllama();
  useStopRepliesOnSignOut(accountId);
  React.useEffect(() => {
    // An account replaces the on-device choice; signing out later returns to Welcome, not to a local session.
    // The Mac's Ollama may hold an account while the person keeps everything on the Mac, so there consent ends it.
    const isReplaced = isMac() ? hasConsent : status === "authenticated";
    if (isReplaced && isOnDeviceOnly) setOnDeviceOnly(false);
  }, [status, hasConsent, isOnDeviceOnly, setOnDeviceOnly]);
  React.useEffect(() => {
    // A previewed frame owns the screen; the guard must not navigate away from it.
    if (PREVIEW !== "") return;
    const target = resolveAuthRoute({
      status,
      isOnLogin,
      hasConsent,
      isOnDeviceOnly,
      isOnboardingStarted,
      isMac: isMac(),
    });
    if (target === "stay") return;
    router.replace(target);
  }, [
    status,
    isOnLogin,
    hasConsent,
    isOnDeviceOnly,
    isOnboardingStarted,
    router,
  ]);
  return null;
}

interface WindowChildrenProps {
  children: React.ReactNode;
}

// The window's device model: a tiled sidebar the person hid is the shell's to say.
function WindowDeviceProvider({ children }: WindowChildrenProps): React.ReactElement {
  const isSidebarHidden = useShellStore((s) => s.isSidebarHidden);
  return <DeviceProvider isSidebarHidden={isSidebarHidden}>{children}</DeviceProvider>;
}

// One per window: its own shell and overlay stores, and the device model that reads them.
function WindowProviders({ children }: WindowChildrenProps): React.ReactElement {
  return (
    <WindowStoresProvider>
      <WindowDeviceProvider>{children}</WindowDeviceProvider>
    </WindowStoresProvider>
  );
}

// The window's overlay host: what is presented over it, and its toasts from the queue, which span the open drawer.
function WindowOverlayHost({ children }: WindowChildrenProps): React.ReactElement {
  const isDrawerOpen = useIsSidebarOver();
  const current = useToastStore((s) => s.items[s.items.length - 1]);
  const onDismiss = useToastStore((s) => s.dismiss);
  const onHold = useToastStore((s) => s.hold);
  const toasts = React.useMemo<WindowToasts>(() => ({ current, onDismiss, onHold }), [current, onDismiss, onHold]);
  return <OverlayHost toasts={toasts} isDrawerOpen={isDrawerOpen}>{children}</OverlayHost>;
}

// The chat overlays belong to the chat routes and Settings over them; elsewhere nothing opens one. Settings presented over
// the window mounts them itself: UIKit opens nothing from under a presented page.
function WindowChatOverlays(): React.ReactElement | null {
  const section = useSegments()[0];
  const isSettingsPresented = useIsFormSheetRoute();
  return section === "c" || (section === "settings" && !isSettingsPresented) ? <ChatOverlays /> : null;
}

// The routes with the chat overlays over them, agreeing on how Settings is presented.
function WindowRoutes(): React.ReactElement {
  const isSettingsPresented = useHeldFormSheetRoute(useSegments()[0] === "settings");
  return (
    <FormSheetRouteProvider value={isSettingsPresented}>
      <RootStack />
      <WindowChatOverlays />
    </FormSheetRouteProvider>
  );
}

// The first screen after the launch outline takes its place without a slide; every later move keeps the system's own.
function RootStack(): React.ReactElement {
  const [isLaunched, setIsLaunched] = React.useState<boolean>(false);
  const isSettingsPresented = useIsFormSheetRoute();
  // Only once that screen is up: the native stack reads the animation late, so an earlier change would bring the slide back.
  const listenersFor = React.useCallback(
    ({ route }: { route: { name: string } }) => ({
      transitionEnd: (): void => {
        if (route.name !== "index") setIsLaunched(true);
      },
    }),
    [],
  );
  const optionsFor = React.useCallback(
    ({ route }: { route: { name: string } }) =>
      route.name === "settings" && isSettingsPresented
        ? ({ headerShown: false, presentation: "transparentModal", animation: "fade" } as const)
        : ({ headerShown: false, animation: isLaunched ? "default" : "none" } as const),
    [isLaunched, isSettingsPresented],
  );
  return <Stack screenOptions={optionsFor} screenListeners={listenersFor} />;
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
  const { accountId } = useAuthContext();
  return (
    <DbProvider
      userId={accountId ?? LOCAL_ACCOUNT_ID}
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
        <WindowProviders>
          <KeyboardProvider>
            <QueryClientProvider client={queryClient}>
              <ApiProvider>
                <AuthProvider>
                  <ScopedDbProvider>
                    <ThemeProvider>
                      <WindowOverlayHost>
                        <AuthRouteGuard />
                        {PreviewHost !== null && PREVIEW !== "" ? (
                          <PreviewHost />
                        ) : (
                          <WindowRoutes />
                        )}
                        <SystemChrome />
                      </WindowOverlayHost>
                    </ThemeProvider>
                  </ScopedDbProvider>
                </AuthProvider>
              </ApiProvider>
            </QueryClientProvider>
          </KeyboardProvider>
        </WindowProviders>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
