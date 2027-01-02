// Settings is a stack of pushed pages with no native header: each page draws its own back orb and title. On regular width
// the stack sits in a card over the chat. The model picker that Default model and On-device models open is the window's.

import { Stack, useIsFocused, useNavigation, useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import { ChatOverlays } from "@/components/chat/ChatOverlays";
import { FormSheet } from "@/components/layout/FormSheet";
import { useIsFormSheetRoute } from "@/components/layout/formSheetRoute";
import { MacSettingsLink } from "@/components/mac/MacSettingsLink";
import { useCloseOnEscape } from "@/components/settings/useCloseOnEscape";
import { useDevice } from "@/lib/device/DeviceProvider";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { useSettingsOpenForLinks } from "@/modules/settings/lib/settingsLink";

// The Mac's Settings are a window of their own, so an address that leads here opens it over the chats.
export default function SettingsLayout(): React.ReactElement {
  return IS_MAC_BUILD ? <MacSettingsLink /> : <SettingsStack />;
}

function SettingsStack(): React.ReactElement {
  const colors = useThemeColors();
  const router = useRouter();
  const navigation = useNavigation();
  const isCard = useDevice().formSheet !== null;
  const isPresented = useIsFormSheetRoute();
  // False for the page drawn ahead behind the chat (usePreloadSettings).
  const isOpen = useIsFocused();
  useSettingsOpenForLinks(isOpen);
  // Closes the whole route, whichever page is showing inside it.
  const close = useCallback((): void => {
    if (navigation.canGoBack()) navigation.goBack();
    else router.replace("/c");
  }, [navigation, router]);
  const [isCovered, setIsCovered] = useState<boolean>(false);
  // A swipe back beside the card, or over a page's alert, would leave all of Settings at once. A route may set its options
  // only once it is open.
  const canSwipe = !isCard && !isCovered;
  useEffect(() => {
    if (isOpen) navigation.setOptions({ gestureEnabled: canSwipe });
  }, [canSwipe, isOpen, navigation]);
  useCloseOnEscape(isOpen && isCard, close);
  return (
    <FormSheet
      isPresented={isPresented}
      isActive={isOpen}
      onClose={close}
      onCoveredChange={setIsCovered}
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
