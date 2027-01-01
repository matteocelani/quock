// The Settings window: a React surface of its own beside the main window's, in the same JS context. The system draws its
// title and its panes; this draws the pane under them and tells the window how tall it is.

import React, { useEffect, useRef } from "react";
import { View, type LayoutChangeEvent } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { MacToasts } from "@/components/mac/MacToasts";
import { GeneralPane } from "@/components/mac/settings/GeneralPane";
import { MemoryPane } from "@/components/mac/settings/MemoryPane";
import { OllamaPane } from "@/components/mac/settings/OllamaPane";
import { PrivacyPane } from "@/components/mac/settings/PrivacyPane";
import { SETTINGS_PANES, parseSettingsPane } from "@/components/mac/settings/settingsPanes";
import { TextActionsPane } from "@/components/mac/settings/TextActionsPane";
import { StorageErrorScreen } from "@/components/system/StorageErrorScreen";
import { macSettings } from "@/lib/design/tokens/components/macSettings";
import { DeviceProvider, useDevice } from "@/lib/device/DeviceProvider";
import { useWindowToastQueue } from "@/lib/hooks/useWindowToastQueue";
import { MacKeys, type MacKey, type MacKeysHandle } from "@/lib/mac/MacKeys";
import { macShell, onMacShell } from "@/lib/mac/macShell";
import { useMacPrefsStore, type MacSettingsPane } from "@/lib/stores/macPrefs.store";
import { WindowStoresProvider } from "@/lib/stores/windowStores";
import { AppProviders } from "@/modules/auth/context/AppProviders";

const PANES: Record<MacSettingsPane, () => React.ReactElement> = {
  general: GeneralPane,
  ollama: OllamaPane,
  memory: MemoryPane,
  textActions: TextActionsPane,
  privacy: PrivacyPane,
};
const KEYS: readonly MacKey[] = ["escape"];

function SettingsPaneView(): React.ReactElement {
  const pane = useMacPrefsStore((s) => s.settingsPane);
  const setPane = useMacPrefsStore((s) => s.setSettingsPane);
  const { insets } = useDevice();
  const toasts = useWindowToastQueue("settings");
  const keys = useRef<MacKeysHandle>(null);
  const top = Math.max(insets.top, macSettings.chrome);
  useEffect(
    () =>
      onMacShell("onPane", ({ id }) => {
        const next = parseSettingsPane(id);
        if (next !== null) setPane(next);
      }),
    [setPane],
  );
  useEffect(() => {
    macShell.setSettingsPanes(SETTINGS_PANES, pane);
    // A field of the pane before may have had the keyboard, and Escape must still close the window.
    keys.current?.focus();
  }, [pane]);
  const fit = (event: LayoutChangeEvent): void => {
    macShell.setSettingsHeight(Math.ceil(event.nativeEvent.layout.height) + top);
  };
  const Pane = PANES[pane];
  return (
    <View className="flex-1 bg-mac-window" style={{ paddingTop: top }}>
      <MacKeys ref={keys} isFocusable keys={KEYS} onKey={macShell.closeSettings}>
        <View onLayout={fit} style={{ padding: macSettings.form.pad, gap: macSettings.form.gap }} testID={`settings-${pane}-pane`}>
          <Pane />
        </View>
      </MacKeys>
      <MacToasts toasts={toasts} isOverComposer={false} />
    </View>
  );
}

export function MacSettingsWindow(): React.ReactElement {
  return (
    <GestureHandlerRootView className="flex-1">
      <SafeAreaProvider>
        <WindowStoresProvider>
          <DeviceProvider>
            <AppProviders
              fallback={null}
              errorFallback={(retry): React.ReactElement => <StorageErrorScreen onRetry={retry} />}
            >
              <SettingsPaneView />
            </AppProviders>
          </DeviceProvider>
        </WindowStoresProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
