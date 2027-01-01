// What a window beside the main one stands on: a React surface of its own in the same JS context, with its own stores,
// sheets and toasts.

import React, { useState } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { OverlayHost } from "@/components/layout/OverlayHost";
import { MacToasts } from "@/components/mac/MacToasts";
import { StorageErrorScreen } from "@/components/system/StorageErrorScreen";
import { DeviceProvider } from "@/lib/device/DeviceProvider";
import { useWindowToastQueue } from "@/lib/hooks/useWindowToastQueue";
import { MacWindowNameProvider } from "@/lib/mac/MacWindowName";
import { type AppWindow, useMacWindowStore } from "@/lib/stores/macWindow.store";
import { WindowStoresProvider } from "@/lib/stores/windowStores";
import { AppProviders } from "@/modules/auth/context/AppProviders";

export interface MacSideWindowProps {
  name: Exclude<AppWindow, "main">;
  textScale?: number;
  children: React.ReactNode;
}

const retryStorage = (retry: () => void): React.ReactElement => (
  <StorageErrorScreen onRetry={retry} />
);

function SideOverlayHost({
  name,
  children,
}: Pick<MacSideWindowProps, "name" | "children">): React.ReactElement {
  const toasts = useWindowToastQueue(name);
  return (
    <OverlayHost
      toasts={toasts}
      viewport={<MacToasts toasts={toasts} isOverComposer={false} />}
    >
      {children}
    </OverlayHost>
  );
}

// Expo's splash keeps the surface of a closed window alive, and its page would go on asking Ollama what is in memory.
// Gone is for good: the next window has a surface of its own.
function useIsGone(name: MacSideWindowProps["name"]): boolean {
  const isOpen = useMacWindowStore((s) => s.openWindows.includes(name));
  const [seen, setSeen] = useState<"opening" | "open" | "gone">(
    isOpen ? "open" : "opening",
  );
  if (isOpen && seen === "opening") setSeen("open");
  if (!isOpen && seen === "open") setSeen("gone");
  return seen === "gone";
}

export function MacSideWindow({
  name,
  textScale = 1,
  children,
}: MacSideWindowProps): React.ReactElement | null {
  if (useIsGone(name)) return null;
  return (
    <GestureHandlerRootView className="flex-1">
      <SafeAreaProvider>
        <WindowStoresProvider>
          <DeviceProvider isSidebarHidden textScale={textScale}>
            <AppProviders fallback={null} errorFallback={retryStorage}>
              <MacWindowNameProvider value={name}>
                <SideOverlayHost name={name}>{children}</SideOverlayHost>
              </MacWindowNameProvider>
            </AppProviders>
          </DeviceProvider>
        </WindowStoresProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
