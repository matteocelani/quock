// Appearance, the reading size, the model of a new chat, and the notification. A change applies at once.

import React, { useMemo } from "react";
import { Linking } from "react-native";
import { MacPopupButton } from "@/components/mac/MacPopupButton";
import { MacSwitch } from "@/components/mac/MacSwitch";
import { useMacModelMenu } from "@/components/mac/useMacModelMenu";
import { SettingsGroup, SettingsRow } from "@/components/mac/settings/SettingsForm";
import type { MacMenuItem } from "@/lib/mac/types";
import { isAnswerNotificationSupported } from "@/lib/notifications/answerNotification";
import { MAC_TEXT_SIZES, useMacPrefsStore, type MacTextSize } from "@/lib/stores/macPrefs.store";
import { useSettingsStore, type ThemeMode } from "@/lib/stores/settings.store";
import { useSelectedModel } from "@/modules/models/hooks/useSelectedModel";
import { formatModelName } from "@/modules/models/lib/formatModelName";
import { useAnswerNotificationSetting } from "@/modules/settings/hooks/useAnswerNotificationSetting";

const NOTIFICATION_SETTINGS = "x-apple.systempreferences:com.apple.Notifications-Settings.extension";

const APPEARANCES: Record<ThemeMode, string> = { system: "System", light: "Light", dark: "Dark" };
const APPEARANCE_ORDER: readonly ThemeMode[] = ["system", "light", "dark"];
const TEXT_SIZES: Record<MacTextSize, string> = { 13: "Small", 14: "Default", 16: "Large", 18: "Larger", 21: "Largest" };

function openNotificationSettings(): void {
  Linking.openURL(NOTIFICATION_SETTINGS).catch((err: unknown) => {
    console.warn("[settings] could not open System Settings", err);
  });
}

// design: 50-settings.mac.html#Mac · Settings window · General
export function GeneralPane(): React.ReactElement {
  const themeMode = useSettingsStore((s) => s.themeMode);
  const setThemeMode = useSettingsStore((s) => s.setThemeMode);
  const textSize = useMacPrefsStore((s) => s.textSize);
  const setTextSize = useMacPrefsStore((s) => s.setTextSize);
  const { model, setModel } = useSelectedModel();
  const selectedName = model?.name ?? null;
  const models = useMacModelMenu({ selectedName, onSelect: setModel, isManageShown: false });
  const notifications = useAnswerNotificationSetting();
  const appearances = useMemo<MacMenuItem[]>(
    () => APPEARANCE_ORDER.map((mode) => ({ id: mode, title: APPEARANCES[mode], isChecked: mode === themeMode })),
    [themeMode],
  );
  const sizes = useMemo<MacMenuItem[]>(
    () => MAC_TEXT_SIZES.map((size) => ({ id: String(size), title: TEXT_SIZES[size], isChecked: size === textSize })),
    [textSize],
  );
  const pickAppearance = (id: string): void => {
    const mode = APPEARANCE_ORDER.find((candidate) => candidate === id);
    if (mode !== undefined) setThemeMode(mode);
  };
  const pickSize = (id: string): void => {
    const size = MAC_TEXT_SIZES.find((candidate) => String(candidate) === id);
    if (size !== undefined) setTextSize(size);
  };
  return (
    <>
      <SettingsGroup>
        <SettingsRow label="Appearance">
          <MacPopupButton
            value={APPEARANCES[themeMode]}
            menu={appearances}
            onItemPress={pickAppearance}
            accessibilityLabel="Appearance"
            testID="settings-appearance"
          />
        </SettingsRow>
        <SettingsRow label="Text size">
          <MacPopupButton
            value={TEXT_SIZES[textSize]}
            menu={sizes}
            onItemPress={pickSize}
            accessibilityLabel="Text size"
            testID="settings-text-size"
          />
        </SettingsRow>
      </SettingsGroup>
      <SettingsGroup footer="Used for new chats. Open chats keep their model.">
        <SettingsRow label="Default model">
          <MacPopupButton
            value={selectedName === null ? "Choose Model" : formatModelName(selectedName)}
            menu={models.items}
            onItemPress={models.onItemPress}
            accessibilityLabel="Default model"
            testID="settings-default-model"
          />
        </SettingsRow>
      </SettingsGroup>
      {isAnswerNotificationSupported ? (
        <SettingsGroup
          {...(notifications.isDenied
            ? {
                footer: "Notifications are off for Quock in System Settings.",
                footerAction: { label: "Open", onPress: openNotificationSettings },
              }
            : { footer: "Get notified when a reply finishes while Quock is in the background." })}
        >
          <SettingsRow label="Answer notifications">
            <MacSwitch
              isOn={notifications.isEnabled}
              onValueChange={notifications.onChange}
              accessibilityLabel="Answer notifications"
              testID="settings-notifications"
            />
          </SettingsRow>
        </SettingsGroup>
      ) : null}
    </>
  );
}
