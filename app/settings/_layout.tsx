// Settings is a stack of pushed pages with no native header: each page draws its own back orb and title. On regular width
// the stack sits in a card over the chat. The model picker that Default model and On-device models open is the window's.

import { Stack, useIsFocused, useNavigation, useRouter } from "expo-router";
import React, { useCallback, useEffect } from "react";
import { ChatOverlays } from "@/components/chat/ChatOverlays";
import { FormSheet } from "@/components/layout/FormSheet";
import { useIsFormSheetRoute } from "@/components/layout/formSheetRoute";
import { useIsSheetPresented } from "@/components/layout/OverlayHost";
import { useDevice } from "@/lib/device/DeviceProvider";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { onKeyCommand } from "@/modules/chat/lib/composerIntake";

interface EscapeKeyProps {
  onClose: () => void;
}

// Esc on a hardware keyboard closes the card, but never from under a sheet opened over it.
function EscapeKey({ onClose }: EscapeKeyProps): null {
  const isUnderSheet = useIsSheetPresented();
  useEffect(
    () =>
      onKeyCommand((command) => {
        if (command === "stopReply" && !isUnderSheet) onClose();
      }),
    [isUnderSheet, onClose],
  );
  return null;
}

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
  return (
    <FormSheet
      isPresented={isPresented}
      isActive={isOpen}
      onClose={close}
      overlays={
        isOpen ? (
          <>
            {isPresented ? <ChatOverlays /> : null}
            {isCard ? <EscapeKey onClose={close} /> : null}
          </>
        ) : null
      }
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
