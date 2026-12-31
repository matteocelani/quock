// The Settings root: the profile header that opens Account, then Models, Chat, Appearance, Privacy & data, About and Sign Out.

import { useRouter } from "expo-router";
import React, { useCallback, useRef, useState } from "react";
import { View } from "react-native";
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
import { SettingsPage } from "@/components/settings/SettingsPage";
import type { SettingsSample } from "@/components/settings/settingsSample";
import { ThemeMenu } from "@/components/settings/ThemeMenu";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Row } from "@/components/patterns/Row";
import { Pressable } from "@/components/ui/Pressable";
import { Section } from "@/components/patterns/Section";
import { Stack } from "@/components/ui/Stack";
import { Switch } from "@/components/ui/Switch";
import { Text } from "@/components/ui/Text";
import { anchorRelativeTo } from "@/lib/geometry/anchorRect";
import { componentLayout } from "@/lib/design/tokens";
import { space } from "@/lib/design/tokens/foundation";
import { useTextScale } from "@/lib/device/textScale";
import { signOutFailedToast } from "@/lib/hooks/toastCatalog";
import { useToast } from "@/lib/hooks/useToast";
import { isAnswerNotificationSupported } from "@/lib/notifications/answerNotification";
import { APPLE_INTELLIGENCE_LABEL } from "@/lib/onDevice/appleIntelligence";
import { useSettingsStore } from "@/lib/stores/settings.store";
import { useOverlayStore } from "@/lib/stores/overlay.store";
import { useTheme, type ThemeMode } from "@/lib/theme/ThemeContext";
import type { AnchorRect } from "@/lib/types/geometry";
import { useAuth, useSignOut } from "@/modules/auth/hooks/useAuth";
import { useStartSignIn } from "@/modules/auth/hooks/useStartSignIn";
import { useListInstalledOnDeviceModels } from "@/modules/models/hooks/useOnDeviceModels";
import { useOnDeviceSupport } from "@/modules/models/hooks/useOnDeviceSupport";
import { useSelectedModel } from "@/modules/models/hooks/useSelectedModel";
import { formatModelName } from "@/modules/models/lib/formatModelName";
import { useClearChats } from "@/modules/settings/hooks/useClearChats";
import {
  countCustomInstructions,
  formatChatSize,
  formatCustomCount,
  formatMemoryValue,
  formatOnDeviceSummary,
} from "@/modules/settings/lib/settingsSummary";

const THEME_LABELS: Record<ThemeMode, string> = {
  system: "System",
  light: "Light",
  dark: "Dark",
};
const ANSWER_NOTIFICATION_FOOTNOTE = "Get notified when a reply finishes while Quock is in the background.";
const NO_ANCHOR: AnchorRect = { top: 0, bottom: 0, left: 0, width: 0 };
const PROFILE_PAD_TOP = space[6];

export interface SettingsRootProps {
  sample?: SettingsSample;
}

// design: 50-settings.html#Settings · AX3
export function SettingsRoot({ sample }: SettingsRootProps): React.ReactElement {
  const router = useRouter();
  const { isLarge: isLargeText } = useTextScale();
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
  const { canDownload, hasLocalModels } = useOnDeviceSupport();
  const { isChooserOpen, openChooser, closeChooser, clearMine, clearDevice, totalChatBytes, deviceBytes } =
    useClearChats();
  const themeRowRef = useRef<View>(null);
  const [themeAnchor, setThemeAnchor] = useState<AnchorRect | null>(
    sample?.overlay === "theme" ? (sample.themeAnchor ?? null) : null,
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
    // Where nothing can be downloaded, "None installed" would read as nothing to use.
    (canDownload
      ? formatOnDeviceSummary(
          installedModels?.length ?? 0,
          (installedModels ?? []).reduce((sum, m) => sum + m.bytes, 0),
        )
      : APPLE_INTELLIGENCE_LABEL);
  const shownChatBytes = sample?.mineBytes ?? totalChatBytes;
  return (
    <SettingsPage
      title="Settings"
      isRoot
      testID="settings-root"
      isAtEnd={sample?.isAtEnd}
      initialScrollY={sample?.scrollY}
      overlayOriginRef={pageRef}
      overlays={
        <>
          <ThemeMenu
            isOpen={themeAnchor !== null}
            anchor={themeAnchor ?? NO_ANCHOR}
            mode={themeMode}
            onSelect={pickTheme}
            onClose={(): void => setThemeAnchor(null)}
          />
          <ClearChatsChooser
            isOpen={isChooserOpen || sample?.overlay === "clear"}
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
        <Stack align="center" gap={12} style={{ paddingTop: PROFILE_PAD_TOP }}>
          <Avatar isRaised size="lg" uri={sample ? undefined : user?.avatarurl} name={userName} />
          <Stack align="center" gap={2}>
            <Text
              variant="title1"
              weight="bold"
              cap="profileName"
              className="text-center"
              numberOfLines={isLargeText ? undefined : 1}
            >
              {userName}
            </Text>
            {userEmail.length > 0 ? (
              <Text tone="muted" className="text-center" numberOfLines={isLargeText ? undefined : 1}>
                {userEmail}
              </Text>
            ) : null}
          </Stack>
        </Stack>
      </Pressable>
      <Section label="Models">
        <Row icon={Sparkles} label="Default model" value={modelLabel} accessory="chevron" onPress={openModelPicker} />
        {sample !== undefined || hasLocalModels ? (
          <Row
            icon={Smartphone}
            label="On-device models"
            subtitle={onDeviceSummary}
            accessory="chevron"
            onPress={openLocalModels}
          />
        ) : null}
      </Section>
      <Section label="Chat" footer={isAnswerNotificationSupported ? ANSWER_NOTIFICATION_FOOTNOTE : undefined}>
        <Row
          icon={TextCursorInput}
          label="Text actions"
          value={formatCustomCount(customCount)}
          accessory="chevron"
          onPress={(): void => router.push("/settings/text-actions")}
        />
        <Row
          icon={BookUser}
          label="Memory"
          value={formatMemoryValue(isMemoryEnabled)}
          accessory="chevron"
          onPress={(): void => router.push("/settings/memory")}
        />
        {isAnswerNotificationSupported ? <AnswerNotificationRow /> : null}
      </Section>
      <Section label="Appearance">
        <Row
          ref={themeRowRef}
          icon={SunMoon}
          label="Theme"
          value={THEME_LABELS[themeMode]}
          accessory="updown"
          onPress={openThemeMenu}
          testID="settings-theme"
        />
        <Row
          icon={Vibrate}
          label="Haptics"
          trailing={<Switch isOn={isHapticsEnabled} onValueChange={setHapticsEnabled} accessibilityLabel="Haptics" />}
        />
      </Section>
      <Section label="Privacy & data">
        <Row
          icon={ShieldCheck}
          label="AI data sharing"
          accessory="chevron"
          onPress={(): void => router.push("/settings/ai-data")}
          testID="settings-ai-data"
        />
        <Row icon={Trash2} label="Clear chats" value={formatChatSize(shownChatBytes)} onPress={openChooser} />
      </Section>
      <Section>
        <Row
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
