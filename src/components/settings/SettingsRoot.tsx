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
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { ListRow } from "@/components/patterns/ListRow";
import { Pressable } from "@/components/ui/Pressable";
import { Section } from "@/components/patterns/Section";
import { Switch } from "@/components/ui/Switch";
import { anchorRelativeTo } from "@/lib/geometry/anchorRect";
import { componentLayout } from "@/lib/design/tokens";
import { useIsLargeText } from "@/lib/hooks/useIsLargeText";
import { signOutFailedToast } from "@/lib/hooks/toastCatalog";
import { useToast } from "@/lib/hooks/useToast";
import { isAnswerNotificationSupported } from "@/lib/notifications/answerNotification";
import { isOnDeviceSupported } from "@/lib/onDevice/onDeviceLLM";
import { useSettingsStore } from "@/lib/stores/settings.store";
import { useOverlayStore } from "@/lib/stores/overlay.store";
import { useTheme, type ThemeMode } from "@/lib/theme/ThemeContext";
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

export interface SettingsRootProps {
  sample?: SettingsSample;
}

// design: 50-settings.html#Settings · AX3
export function SettingsRoot({ sample }: SettingsRootProps): React.ReactElement {
  const router = useRouter();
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
  const openPicker = useOverlayStore((s) => s.openModelPicker);
  const openModelPicker = useCallback((): void => openPicker("default"), [openPicker]);
  const openLocalModels = useCallback((): void => openPicker("default", "local"), [openPicker]);
  const selected = useSelectedModel();
  const { data: installedModels } = useListInstalledOnDeviceModels();
  const { isChooserOpen, openChooser, closeChooser, clearMine, clearDevice, totalChatBytes, deviceBytes } =
    useClearChats();
  const themeRowRef = useRef<View>(null);
  const [themeAnchor, setThemeAnchor] = useState<AnchorRect | null>(
    sample?.overlay === "theme" ? SAMPLE_THEME_ANCHOR : null,
  );
  const pageRef = useRef<View>(null);
  // Measured against the page the menu is laid out in, so Android's viewport offset cancels out.
  const openThemeMenu = useCallback((): void => {
    const page = pageRef.current;
    themeRowRef.current?.measureInWindow((x, y, width, height) => {
      if (!page) return;
      page.measureInWindow((originX, originY) => {
        setThemeAnchor(anchorRelativeTo({ x, y, width, height }, { x: originX, y: originY }));
      });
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
  const retrySignOutRef = useRef<() => void>(() => undefined);
  const handleSignOut = useCallback((): void => {
    // With no account (on-device only) the same row signs in.
    if (!isAuthenticated) {
      startSignIn();
      return;
    }
    signOut().catch((err: unknown) => {
      console.warn("SettingsRoot: signOut failed", err);
      toast(signOutFailedToast((): void => retrySignOutRef.current()));
    });
  }, [isAuthenticated, signOut, startSignIn, toast]);
  retrySignOutRef.current = handleSignOut;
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
      overlayOriginRef={pageRef}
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
      {/* design: 50-settings.html#Settings · top */}
      <Pressable
        // Without an account there is nothing for Account to show: the header signs in, as the Sign In pill does.
        onPress={(): void => (isSignedIn ? router.push("/settings/account") : startSignIn())}
        accessibilityLabel={isSignedIn ? `Account, ${userName}` : `${userName}, Sign In`}
        testID="settings-profile"
        scale={1}
      >
        <View className="items-center" style={{ gap: 12, paddingTop: 6 }}>
          <Avatar isRaised size="lg" uri={sample ? undefined : user?.avatarurl} name={userName} />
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
          trailing={<Switch isOn={isHapticsEnabled} onValueChange={setHapticsEnabled} accessibilityLabel="Haptics" />}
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
          renderGlyph={(color, scale): React.ReactNode => (
            <QuockSvg width={componentLayout.listSection.bearGlyph * scale} height={componentLayout.listSection.bearGlyph * scale} color={color} />
          )}
          label="About Quock"
          accessory="chevron"
          onPress={(): void => router.push("/settings/about")}
          testID="settings-about"
        />
      </Section>
      {/* design: 50-settings.html#Settings · bottom */}
      <Button variant="card" tone={isSignedIn ? "destructive" : "default"} size="lg" isFullWidth onPress={handleSignOut} testID="settings-signout">
        {isSignedIn ? "Sign Out" : "Sign In"}
      </Button>
    </SettingsPage>
  );
}
