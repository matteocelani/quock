// Settings pane inside AccountSheet — appearance + chat preferences. About/legal lives in AboutView.

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import BookUser from "lucide-react-native/icons/book-user";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import ChevronsUpDown from "lucide-react-native/icons/chevrons-up-down";
import Palette from "lucide-react-native/icons/palette";
import ShieldCheck from "lucide-react-native/icons/shield-check";
import Smartphone from "lucide-react-native/icons/smartphone";
import ALargeSmall from "lucide-react-native/icons/a-large-small";
import Sparkles from "lucide-react-native/icons/sparkles";
import Trash2 from "lucide-react-native/icons/trash-2";
import QuockSvg from "@/assets/icons/Quock.svg";
import { Avatar } from "@/components/ui/Avatar";
import { Pressable } from "@/components/ui/Pressable";
import Vibrate from "lucide-react-native/icons/vibrate";
import { AnswerNotificationRow } from "@/components/settings/AnswerNotificationRow";
import { ClearChatsChooser } from "@/components/settings/ClearChatsChooser";
import { formatOnDeviceSummary } from "@/components/settings/onDeviceSummary";
import { ThemeMenu } from "@/components/settings/ThemeMenu";
import { ListRow } from "@/components/ui/ListRow";
import { Section } from "@/components/ui/Section";
import { Switch } from "@/components/ui/Switch";
import {
  useTheme,
  useThemeColors,
  type ThemeMode,
} from "@/lib/theme/ThemeContext";
import { componentLayout, iconSize, motion, size, strokeWidth } from "@/lib/design/tokens";
import { useIsLargeText } from "@/lib/hooks/useIsLargeText";
import { isAnswerNotificationSupported } from "@/lib/notifications/answerNotification";
import { isOnDeviceSupported } from "@/lib/onDevice/onDeviceLLM";
import { useUIStore } from "@/lib/stores/ui.store";
import type { AnchorRect } from "@/lib/types/geometry";
import { formatBytes } from "@/modules/chat/lib/formatBytes";
import { formatModelName } from "@/modules/models/lib/formatModelName";
import { useSelectedModel } from "@/modules/models/hooks/useSelectedModel";
import { useListInstalledOnDeviceModels } from "@/modules/models/hooks/useOnDeviceModels";
import { useClearChats } from "@/modules/settings/hooks/useClearChats";
import {
  SETTINGS_SCROLL_PAD_BOTTOM,
  SETTINGS_SCROLL_PAD_TOP,
} from "@/modules/settings/constants";
import { useSettingsStore } from "@/lib/stores/settings.store";
import {
  countCustomInstructions,
  formatCustomCount,
  formatMemoryValue,
} from "@/modules/settings/lib/settingsSummary";

const THEME_LABELS: Record<ThemeMode, string> = {
  system: "System",
  light: "Light",
  dark: "Dark",
};

function ValueTrailing({ value, children }: { value: string; children: React.ReactNode }): React.ReactElement {
  return (
    <View className="flex-row items-center gap-1.5">
      <Text className="font-sans text-body text-label-secondary" numberOfLines={1}>
        {value}
      </Text>
      {children}
    </View>
  );
}

// A row's value sits beside its title; at accessibility sizes it moves under the title and only the glyph stays trailing.
function valueRowProps(
  isLargeText: boolean,
  value: string,
  glyph: React.ReactNode,
): { subtitle?: string; trailing: React.ReactNode } {
  return isLargeText
    ? { subtitle: value, trailing: glyph }
    : { trailing: <ValueTrailing value={value}>{glyph}</ValueTrailing> };
}

export interface SettingsViewProps {
  onChangeModel?: () => void;
  onOpenTextActions?: () => void;
  onOpenMemory?: () => void;
  onOpenAiData?: () => void;
  onOpenAbout?: () => void;
  onSignOut?: () => void;
  userName?: string;
  userEmail?: string;
  avatarUri?: string;
  // Publishes the centered overlay (the clear-chats chooser) up to AccountSheet so it renders in the Sheet's
  // `overlays` slot — full-display centering, not inside the settings card. Null clears it.
  onRenderOverlays?: (overlays: React.ReactNode) => void;
}

export function SettingsView({
  onChangeModel,
  onOpenTextActions,
  onOpenMemory,
  onOpenAiData,
  onOpenAbout,
  onSignOut,
  userName = "Guest",
  userEmail = "",
  avatarUri,
  onRenderOverlays,
}: SettingsViewProps): React.ReactElement {
  const colors = useThemeColors();
  const isLargeText = useIsLargeText();
  const { mode: themeMode, setMode: setThemeMode } = useTheme();
  const haptics = useSettingsStore((s) => s.hapticsEnabled);
  const setHapticsEnabled = useSettingsStore((s) => s.setHapticsEnabled);
  const isMemoryEnabled = useSettingsStore((s) => s.isMemoryEnabled);
  const {
    isChooserOpen,
    openChooser,
    closeChooser,
    clearMine,
    clearDevice,
    totalChatBytes,
    deviceBytes,
  } = useClearChats();
  const selected = useSelectedModel();
  const customCount = useSettingsStore((st) =>
    countCustomInstructions(st.deepDiveInstruction, st.webSearchInstruction),
  );
  // The menu opens over the row, so its window rect is read at press time.
  const themeRowRef = useRef<View>(null);
  const [themeAnchor, setThemeAnchor] = useState<AnchorRect | null>(null);
  const openThemeMenu = useCallback((): void => {
    themeRowRef.current?.measureInWindow((x, y, width, height) => {
      setThemeAnchor({ top: y, bottom: y + height, left: x, width });
    });
  }, []);
  const closeThemeMenu = useCallback((): void => {
    setThemeAnchor(null);
  }, []);
  const handleThemeChange = useCallback(
    (next: ThemeMode): void => {
      setThemeMode(next);
      setThemeAnchor(null);
    },
    [setThemeMode],
  );
  const switchToLocalModels = useUIStore((st) => st.switchToLocalModelsFromAccount);
  const isOnDeviceAvailable = isOnDeviceSupported();
  const { data: installedModels } = useListInstalledOnDeviceModels();
  const onDeviceSummary = formatOnDeviceSummary(
    installedModels?.length ?? 0,
    (installedModels ?? []).reduce((sum, m) => sum + m.bytes, 0),
  );
  const handleHapticsChange = useCallback(
    (next: boolean): void => {
      setHapticsEnabled(next);
    },
    [setHapticsEnabled],
  );
  const overlays = useMemo(
    () => (
      <>
        <ClearChatsChooser
          visible={isChooserOpen}
          mineBytes={totalChatBytes}
          deviceBytes={deviceBytes}
          onChooseMine={clearMine}
          onChooseDevice={clearDevice}
          onCancel={closeChooser}
        />
        <ThemeMenu
          visible={themeAnchor !== null}
          anchor={themeAnchor ?? { top: 0, bottom: 0, left: 0, width: 0 }}
          mode={themeMode}
          onSelect={handleThemeChange}
          onClose={closeThemeMenu}
        />
      </>
    ),
    [
      isChooserOpen,
      totalChatBytes,
      deviceBytes,
      clearMine,
      clearDevice,
      closeChooser,
      themeAnchor,
      themeMode,
      handleThemeChange,
      closeThemeMenu,
    ],
  );
  useEffect(() => {
    onRenderOverlays?.(overlays);
  }, [onRenderOverlays, overlays]);
  useEffect(
    () => (): void => {
      onRenderOverlays?.(null);
    },
    [onRenderOverlays],
  );
  // ChatHome's onChangeModel already closes the sheet and schedules the picker; calling onClose() here would double-fire the dismiss.
  const handleChangeModel = useCallback((): void => {
    onChangeModel?.();
  }, [onChangeModel]);
  const modelLabel = selected.model
    ? formatModelName(selected.model.name)
    : "Not set";
  const chevron = (
    <ChevronRight
      size={iconSize.md}
      color={colors.labelTertiary}
      strokeWidth={strokeWidth.bold}
    />
  );
  return (
    <>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingTop: SETTINGS_SCROLL_PAD_TOP,
          paddingBottom: SETTINGS_SCROLL_PAD_BOTTOM,
        }}
        showsVerticalScrollIndicator={false}
        bounces
        decelerationRate="normal"
        keyboardShouldPersistTaps="handled"
      >
        {/* Profile header: centred avatar, name and email, as in the Settings frame. */}
        <View
          className="items-center mb-6 px-4"
          style={{ gap: 12 }}
          testID="settings-profile"
        >
          <Avatar uri={avatarUri} name={userName} size={size.settingsAvatar} />
          <View className="items-center" style={{ gap: 2 }}>
            <Text
              className="font-sans font-bold text-title-1 text-foreground text-center"
              numberOfLines={isLargeText ? undefined : 1}
            >
              {userName}
            </Text>
            {userEmail.length > 0 ? (
              <Text
                className="font-sans text-body text-label-secondary text-center"
                numberOfLines={isLargeText ? undefined : 1}
              >
                {userEmail}
              </Text>
            ) : null}
          </View>
        </View>
        <Section label="Models">
          <ListRow
            icon={Sparkles}
            label="Default model"
            onPress={handleChangeModel}
            {...valueRowProps(isLargeText, modelLabel, chevron)}
            showDivider={isOnDeviceAvailable}
          />
          {isOnDeviceAvailable ? (
            <ListRow
              icon={Smartphone}
              label="On-device models"
              subtitle={onDeviceSummary}
              onPress={switchToLocalModels}
              trailing={chevron}
              showDivider={false}
            />
          ) : null}
        </Section>
        <Section
          label="Chat"
          footer={
            isAnswerNotificationSupported
              ? "Get notified when a reply finishes while Quock is in the background."
              : undefined
          }
        >
          <ListRow
            icon={ALargeSmall}
            label="Text actions"
            onPress={onOpenTextActions}
            {...valueRowProps(isLargeText, formatCustomCount(customCount), chevron)}
          />
          <ListRow
            icon={BookUser}
            label="Memory"
            onPress={onOpenMemory}
            {...valueRowProps(isLargeText, formatMemoryValue(isMemoryEnabled), chevron)}
            showDivider={isAnswerNotificationSupported}
          />
          <AnswerNotificationRow />
        </Section>
        <Section label="Appearance">
          <View ref={themeRowRef} collapsable={false}>
            <ListRow
              icon={Palette}
              label="Theme"
              onPress={openThemeMenu}
              {...valueRowProps(
                isLargeText,
                THEME_LABELS[themeMode],
                <ChevronsUpDown size={iconSize.md} color={colors.labelTertiary} />,
              )}
            />
          </View>
          <ListRow
            icon={Vibrate}
            label="Haptics"
            trailing={
              <Switch value={haptics} onValueChange={handleHapticsChange} />
            }
            showDivider={false}
          />
        </Section>
        <Section label="Privacy & data">
          <ListRow
            icon={ShieldCheck}
            label="AI data sharing"
            onPress={onOpenAiData}
            trailing={chevron}
            testID="settings-ai-data"
          />
          <ListRow
            icon={Trash2}
            label="Clear chats"
            {...valueRowProps(
              isLargeText,
              totalChatBytes > 0 ? formatBytes(totalChatBytes) : "Empty",
              null,
            )}
            onPress={openChooser}
            showDivider={false}
          />
        </Section>
        <Section>
          <ListRow
            leading={
              <View
                className="items-center justify-center bg-fill-tertiary"
                style={{
                  width: componentLayout.listSection.iconTile,
                  height: componentLayout.listSection.iconTile,
                  borderRadius: componentLayout.listSection.iconTileRadius,
                }}
              >
                <QuockSvg width={iconSize.lg} height={iconSize.lg} color={colors.foreground} />
              </View>
            }
            label="About Quock"
            onPress={onOpenAbout}
            trailing={chevron}
            showDivider={false}
            testID="settings-about"
          />
        </Section>
        {/* The only Sign Out: a card-surface pill with a red label, set apart from the lists. */}
        <View style={{ marginHorizontal: componentLayout.listSection.insetX }}>
          <Pressable
            onPress={onSignOut}
            scale={motion.scalePressFirm}
            accessibilityLabel="Sign Out"
            testID="settings-signout"
          >
            <View
              className="items-center justify-center bg-surface-raised-card"
              style={{
                minHeight: componentLayout.listSection.rowHeightRegular,
                borderRadius: componentLayout.listSection.cardRadius,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: colors.separator,
              }}
            >
              <Text className="font-sans font-semibold text-body text-destructive">
                Sign Out
              </Text>
            </View>
          </Pressable>
        </View>
      </ScrollView>
    </>
  );
}
