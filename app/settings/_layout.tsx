// Settings is a stack of pushed pages with no native header: each page draws its own back orb and title. On regular width
// the stack sits in a card over the chat. The model picker that Default model and On-device models open is the window's.

import { Stack, useIsFocused, useNavigation, useRouter } from "expo-router";
import React, { useCallback } from "react";
import { ChatOverlays } from "@/components/chat/ChatOverlays";
import { FormSheet } from "@/components/layout/FormSheet";
import { useIsFormSheetRoute } from "@/components/layout/formSheetRoute";
import { useCloseOnEscape } from "@/components/settings/useCloseOnEscape";
import { useDevice } from "@/lib/device/DeviceProvider";
import { useThemeColors } from "@/lib/theme/ThemeContext";

export default function SettingsLayout(): React.ReactElement {
  const colors = useThemeColors();
  const router = useRouter();
  const navigation = useNavigation();
  const isCard = useDevice().formSheet !== null;
  const isPresented = useIsFormSheetRoute();
  // False for the page drawn ahead behind the chat (usePreloadSettings).
  const isOpen = useIsFocused();
  // Closes the whole route, whichever page is showing inside it.
  const close = useCallback((): void => {
    if (navigation.canGoBack()) navigation.goBack();
    else router.replace("/c");
  }, [navigation, router]);
  // The frame draws a page's alerts above the stack, so a swipe back over one would leave all of Settings at once.
  const holdSwipe = useCallback(
    (isCovered: boolean): void => navigation.setOptions({ gestureEnabled: !isCovered }),
    [navigation],
  );
  useCloseOnEscape(isOpen && isCard, close);
  return (
    <FormSheet
      isPresented={isPresented}
      isActive={isOpen}
      onClose={close}
      onCoveredChange={holdSwipe}
      overlays={isOpen && isPresented ? <ChatOverlays /> : null}
    >
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: isCard ? colors.surfaceRaised : colors.background },
        }}
      />
    </FormSheet>
  );
}
