// Draws Settings behind the chat once the app is idle, so a tap slides it in at once. Opening it uses that page up, so
// another is drawn after it closes.

import { useIsFocused, useRouter, useSegments } from "expo-router";
import { useEffect, useRef } from "react";
import { Keyboard } from "react-native";
import { mayHoldOnDeviceModel } from "@/lib/onDevice/onDeviceEngine";
import { SETTINGS_PRELOAD_DELAY_MS, SETTINGS_PRELOAD_RETRY_MS } from "@/modules/chat/constants";
import { useStreamingStore } from "@/modules/chat/stores/streaming.store";

export function usePreloadSettings(): void {
  const router = useRouter();
  // False under any other page, the signed-out ones included: the chat stays mounted below them.
  const isOnScreen = useIsFocused();
  // Memory opened straight from a chat leaves the page drawn ahead unused, so only Settings' own page counts.
  const isSettingsOpen = useSegments().join("/") === "settings";
  const isReplying = useStreamingStore((s) => s.streamingChatIds.size > 0);
  const isPreloadedRef = useRef<boolean>(false);
  useEffect(() => {
    if (isSettingsOpen) isPreloadedRef.current = false;
    if (!isOnScreen || isReplying || isPreloadedRef.current) return;
    let idle: number | undefined;
    let timer: ReturnType<typeof setTimeout>;
    const waitForIdle = (): void => {
      idle = requestIdleCallback(preload);
    };
    const preload = (): void => {
      // A local model needs the memory a hidden page would take, and drawing one would stall the letters being typed.
      if (mayHoldOnDeviceModel() || Keyboard.isVisible()) {
        timer = setTimeout(waitForIdle, SETTINGS_PRELOAD_RETRY_MS);
        return;
      }
      isPreloadedRef.current = true;
      router.prefetch("/settings");
    };
    timer = setTimeout(waitForIdle, SETTINGS_PRELOAD_DELAY_MS);
    return (): void => {
      clearTimeout(timer);
      if (idle !== undefined) cancelIdleCallback(idle);
    };
  }, [isOnScreen, isReplying, isSettingsOpen, router]);
}
