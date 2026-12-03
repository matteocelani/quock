// The Settings root: the profile header that opens Account, then Models, Chat, Appearance, Privacy & data, About and Sign Out.

import { useRouter } from "expo-router";
import React, { useCallback, useRef, useState } from "react";
import { Text, View } from "react-native";
import Smartphone from "lucide-react-native/icons/smartphone";
import Sparkles from "lucide-react-native/icons/sparkles";
import BookUser from "lucide-react-native/icons/book-user";
import ShieldCheck from "lucide-react-native/icons/shield-check";
import SunMoon from "lucide-react-native/icons/sun-moon";
import TextCursorInput from "lucide-react-native/icons/text-cursor-input";
import Trash2 from "lucide-react-native/icons/trash-2";
import Vibrate from "lucide-react-native/icons/vibrate";
import QuockSvg from "@/assets/icons/Quock.svg";
import { AnswerNotificationRow } from "@/components/settings/AnswerNotificationRow";
import { ClearChatsChooser } from "@/components/settings/ClearChatsChooser";
import { formatOnDeviceSummary } from "@/components/settings/onDeviceSummary";
import { SettingsPage } from "@/components/settings/SettingsPage";
import type { SettingsSample } from "@/components/settings/settingsSample";
import { ThemeMenu } from "@/components/settings/ThemeMenu";
import { Avatar, getInitials } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { ListRow } from "@/components/ui/ListRow";
import { Pressable } from "@/components/ui/Pressable";
import { Section } from "@/components/ui/Section";
import { Switch } from "@/components/ui/Switch";
import { boxShadow, componentLayout, iconSize, size } from "@/lib/design/tokens";
import { useIsLargeText } from "@/lib/hooks/useIsLargeText";
import { useToast } from "@/lib/hooks/useToast";
import { isAnswerNotificationSupported } from "@/lib/notifications/answerNotification";
import { isOnDeviceSupported } from "@/lib/onDevice/onDeviceLLM";
import { useSettingsStore } from "@/lib/stores/settings.store";
import { useUIStore } from "@/lib/stores/ui.store";
import { useTheme, useThemeColors, type ThemeMode } from "@/lib/theme/ThemeContext";
import type { AnchorRect } from "@/lib/types/geometry";
import { useAuth, useSignOut } from "@/modules/auth/hooks/useAuth";
import { useStartSignIn } from "@/modules/auth/hooks/useStartSignIn";
import { useListInstalledOnDeviceModels } from "@/modules/models/hooks/useOnDeviceModels";
import { useSelectedModel } from "@/modules/models/hooks/useSelectedModel";
import { formatModelName } from "@/modules/models/lib/formatModelName";
import { PROFILE_NAME_MAX_FONT_SCALE } from "@/modules/settings/constants";
import { useClearChats } from "@/modules/settings/hooks/useClearChats";
import {
  countCustomInstructions,
  formatChatSize,
  formatCustomCount,
  formatMemoryValue,
} from "@/modules/settings/lib/settingsSummary";

const THEME_LABELS: Record<ThemeMode, string> = {
  system: "System",
  light: "Light",
  dark: "Dark",
};
const ANSWER_NOTIFICATION_FOOTNOTE = "Get notified when a reply finishes while Quock is in the background.";
const NO_ANCHOR: AnchorRect = { top: 0, bottom: 0, left: 0, width: 0 };
// Where the Theme row sits in the design frame, for the menu of a sample (the frame grows the menu 13pt below its top).
const SAMPLE_THEME_ANCHOR: AnchorRect = { top: 548, bottom: 600, left: 16, width: 370 };

// The profile avatar: a raised disc with the initials, or the account photo when there is one.
function ProfileAvatar({ uri, name }: { uri?: string; name: string }): React.ReactElement {
  const colors = useThemeColors();
  const diameter = size.settingsAvatar;
  return (
    <View
      className="items-center justify-center bg-card"
      style={{
        width: diameter,
        height: diameter,
        borderRadius: diameter / 2,
        borderWidth: componentLayout.listSection.stroke,
        borderColor: colors.separator,
        boxShadow: boxShadow.profileAvatar,
      }}
    >
      {uri !== undefined && uri.length > 0 ? (
        <Avatar uri={uri} name={name} size={diameter} />
      ) : (
        <Text className="font-sans font-semibold text-title-1 text-foreground" maxFontSizeMultiplier={1}>
          {getInitials(name)}
        </Text>
      )}
    </View>
  );
}

export interface SettingsRootProps {
  sample?: SettingsSample;
}

export function SettingsRoot({ sample }: SettingsRootProps): React.ReactElement {
  const router = useRouter();
  const colors = useThemeColors();
  const isLargeText = useIsLargeText();
  const toast = useToast();
  const { user, isAuthenticated } = useAuth();
  const startSignIn = useStartSignIn();
  const { signOut } = useSignOut();
  const { mode: themeMode, setMode: setThemeMode } = useTheme();
  const isHapticsEnabled = useSettingsStore((s) => s.hapticsEnabled);
  const setHapticsEnabled = useSettingsStore((s) => s.setHapticsEnabled);
  const isMemoryEnabled = useSettingsStore((s) => s.isMemoryEnabled);
  const customCount = useSettingsStore((s) =>
    countCustomInstructions(s.deepDiveInstruction, s.webSearchInstruction),
  );
  const openModelPicker = useUIStore((s) => s.openModelPickerAsDefault);
  const openLocalModels = useUIStore((s) => s.openModelPickerLocalAsDefault);
  const selected = useSelectedModel();
  const { data: installedModels } = useListInstalledOnDeviceModels();
  const { isChooserOpen, openChooser, closeChooser, clearMine, clearDevice, totalChatBytes, deviceBytes } =
    useClearChats();
  const themeRowRef = useRef<View>(null);
  const [themeAnchor, setThemeAnchor] = useState<AnchorRect | null>(
    sample?.overlay === "theme" ? SAMPLE_THEME_ANCHOR : null,
  );
  const openThemeMenu = useCallback((): void => {
    themeRowRef.current?.measureInWindow((x, y, width, height) => {
      setThemeAnchor({ top: y, bottom: y + height, left: x, width });
    });
  }, []);
  const pickTheme = useCallback(
    (next: ThemeMode): void => {
      setThemeMode(next);
      setThemeAnchor(null);
    },
    [setThemeMode],
  );
  const isSignedIn = sample?.isSignedIn ?? isAuthenticated;
  const handleSignOut = useCallback((): void => {
    // With no account (on-device only) the same row signs in.
    if (!isAuthenticated) {
      startSignIn();
      return;
    }
    signOut().catch((err: unknown) => {
      console.warn("SettingsRoot: signOut failed", err);
      toast({ title: "Sign-out failed", tone: "error" });
    });
  }, [isAuthenticated, signOut, startSignIn, toast]);
  const userName = sample?.name ?? user?.name ?? "Guest";
  const userEmail = sample?.email ?? user?.email ?? "";
  const modelLabel = sample?.modelLabel ?? (selected.model ? formatModelName(selected.model.name) : "Not set");
  const onDeviceSummary =
    sample?.onDeviceSummary ??
    formatOnDeviceSummary(
      installedModels?.length ?? 0,
      (installedModels ?? []).reduce((sum, m) => sum + m.bytes, 0),
    );
  const shownChatBytes = sample?.mineBytes ?? totalChatBytes;
  return (
    <SettingsPage
      title="Settings"
      testID="settings-root"
      isAtEnd={sample?.isAtEnd}
      initialScrollY={sample?.scrollY}
      overlays={
        <>
          <ThemeMenu
            visible={themeAnchor !== null}
            anchor={themeAnchor ?? NO_ANCHOR}
            mode={themeMode}
            onSelect={pickTheme}
            onClose={(): void => setThemeAnchor(null)}
          />
          <ClearChatsChooser
            visible={isChooserOpen || sample?.overlay === "clear"}
            mineBytes={shownChatBytes}
            deviceBytes={sample?.deviceBytes ?? deviceBytes}
            onChooseMine={clearMine}
            onChooseDevice={clearDevice}
            onCancel={closeChooser}
          />
        </>
      }
    >
      <Pressable
        onPress={(): void => router.push("/settings/account")}
        accessibilityLabel={`Account, ${userName}`}
        testID="settings-profile"
        scale={1}
      >
        <View className="items-center" style={{ gap: 12, paddingTop: 6 }}>
          <ProfileAvatar uri={sample ? undefined : user?.avatarurl} name={userName} />
          <View className="items-center" style={{ gap: 2 }}>
            <Text
              className="font-sans font-bold text-title-1 text-foreground text-center"
              numberOfLines={isLargeText ? undefined : 1}
              maxFontSizeMultiplier={PROFILE_NAME_MAX_FONT_SCALE}
            >
              {userName}
            </Text>
            {userEmail.length > 0 ? (
              <Text className="font-sans text-body text-label-secondary text-center" numberOfLines={isLargeText ? undefined : 1}>
                {userEmail}
              </Text>
            ) : null}
          </View>
        </View>
      </Pressable>
      <Section label="Models">
        <ListRow icon={Sparkles} label="Default model" value={modelLabel} accessory="chevron" onPress={openModelPicker} />
        {sample !== undefined || isOnDeviceSupported() ? (
          <ListRow
            icon={Smartphone}
            label="On-device models"
            subtitle={onDeviceSummary}
            accessory="chevron"
            onPress={openLocalModels}
          />
        ) : null}
      </Section>
      <Section label="Chat" footer={isAnswerNotificationSupported ? ANSWER_NOTIFICATION_FOOTNOTE : undefined}>
        <ListRow
          icon={TextCursorInput}
          label="Text actions"
          value={formatCustomCount(customCount)}
          accessory="chevron"
          onPress={(): void => router.push("/settings/text-actions")}
        />
        <ListRow
          icon={BookUser}
          label="Memory"
          value={formatMemoryValue(isMemoryEnabled)}
          accessory="chevron"
          onPress={(): void => router.push("/settings/memory")}
        />
        {isAnswerNotificationSupported ? <AnswerNotificationRow /> : null}
      </Section>
      <Section label="Appearance">
        <View ref={themeRowRef} collapsable={false}>
          <ListRow
            icon={SunMoon}
            label="Theme"
            value={THEME_LABELS[themeMode]}
            accessory="updown"
            onPress={openThemeMenu}
            testID="settings-theme"
          />
        </View>
        <ListRow
          icon={Vibrate}
          label="Haptics"
          trailing={<Switch value={isHapticsEnabled} onValueChange={setHapticsEnabled} accessibilityLabel="Haptics" />}
        />
      </Section>
      <Section label="Privacy & data">
        <ListRow
          icon={ShieldCheck}
          label="AI data sharing"
          accessory="chevron"
          onPress={(): void => router.push("/settings/ai-data")}
          testID="settings-ai-data"
        />
        <ListRow icon={Trash2} label="Clear chats" value={formatChatSize(shownChatBytes)} onPress={openChooser} />
      </Section>
      <Section>
        <ListRow
          leading={
            <View
              className="items-center justify-center bg-fill-tertiary"
              style={{
                width: isLargeText ? componentLayout.listSection.iconTileLarge : componentLayout.listSection.iconTile,
                height: isLargeText ? componentLayout.listSection.iconTileLarge : componentLayout.listSection.iconTile,
                borderRadius: isLargeText
                  ? componentLayout.listSection.iconTileLargeRadius
                  : componentLayout.listSection.iconTileRadius,
              }}
            >
              <QuockSvg width={iconSize.xl} height={iconSize.xl} color={colors.foreground} />
            </View>
          }
          label="About Quock"
          accessory="chevron"
          onPress={(): void => router.push("/settings/about")}
          testID="settings-about"
        />
      </Section>
      <Button variant={isSignedIn ? "cardDestructive" : "card"} size="lg" fullWidth onPress={handleSignOut} testID="settings-signout">
        {isSignedIn ? "Sign Out" : "Sign In"}
      </Button>
    </SettingsPage>
  );
}
