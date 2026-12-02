// Settings pane inside AccountSheet — appearance + chat preferences. About/legal lives in AboutView.

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import BookUser from "lucide-react-native/icons/book-user";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import ChevronsUpDown from "lucide-react-native/icons/chevrons-up-down";
import Globe from "lucide-react-native/icons/globe";
import Palette from "lucide-react-native/icons/palette";
import Smartphone from "lucide-react-native/icons/smartphone";
import Sparkles from "lucide-react-native/icons/sparkles";
import Trash2 from "lucide-react-native/icons/trash-2";
import Vibrate from "lucide-react-native/icons/vibrate";
import { AnswerNotificationRow } from "@/components/settings/AnswerNotificationRow";
import { ClearChatsChooser } from "@/components/settings/ClearChatsChooser";
import { formatOnDeviceSummary } from "@/components/settings/onDeviceSummary";
import { ThemeMenu } from "@/components/settings/ThemeMenu";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ListRow } from "@/components/ui/ListRow";
import { Section } from "@/components/ui/Section";
import { Switch } from "@/components/ui/Switch";
import {
  useTheme,
  useThemeColors,
  type ThemeMode,
} from "@/lib/theme/ThemeContext";
import { iconSize, strokeWidth } from "@/lib/design/tokens";
import { isOnDeviceSupported } from "@/lib/onDevice/onDeviceLLM";
import { useUIStore } from "@/lib/stores/ui.store";
import type { AnchorRect } from "@/lib/types/geometry";
import { formatBytes } from "@/modules/chat/lib/formatBytes";
import { formatModelName } from "@/modules/models/lib/formatModelName";
import { useSelectedModel } from "@/modules/models/hooks/useSelectedModel";
import { useListInstalledOnDeviceModels } from "@/modules/models/hooks/useOnDeviceModels";
import { useClearChats } from "@/modules/settings/hooks/useClearChats";
import {
  DEFAULT_DEEP_DIVE_INSTRUCTION,
  DEFAULT_WEB_SEARCH_INSTRUCTION,
} from "@/modules/chat/lib/selectionPrompts";
import {
  EXCERPT_INSTRUCTION_MAX_CHARS,
  SETTINGS_SCROLL_PAD_BOTTOM,
  SETTINGS_SCROLL_PAD_TOP,
} from "@/modules/settings/constants";
import { useSettingsStore } from "@/lib/stores/settings.store";

// The two excerpt-menu actions whose wording is editable.
type ExcerptAction = "deepDive" | "webSearch";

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

export interface SettingsViewProps {
  onChangeModel?: () => void;
  // Publishes the centered overlay (the clear-chats chooser) up to AccountSheet so it renders in the Sheet's
  // `overlays` slot — full-display centering, not inside the settings card. Null clears it.
  onRenderOverlays?: (overlays: React.ReactNode) => void;
}

export function SettingsView({
  onChangeModel,
  onRenderOverlays,
}: SettingsViewProps): React.ReactElement {
  const colors = useThemeColors();
  const { mode: themeMode, setMode: setThemeMode } = useTheme();
  const haptics = useSettingsStore((s) => s.hapticsEnabled);
  const setHapticsEnabled = useSettingsStore((s) => s.setHapticsEnabled);
  const isMemoryEnabled = useSettingsStore((s) => s.isMemoryEnabled);
  const setMemoryEnabled = useSettingsStore((s) => s.setMemoryEnabled);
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
  const deepDiveInstruction = useSettingsStore((st) => st.deepDiveInstruction);
  const webSearchInstruction = useSettingsStore(
    (st) => st.webSearchInstruction,
  );
  const setDeepDiveInstruction = useSettingsStore(
    (st) => st.setDeepDiveInstruction,
  );
  const setWebSearchInstruction = useSettingsStore(
    (st) => st.setWebSearchInstruction,
  );
  // Which excerpt action is being reworded, and the live draft. Null = the editor is closed.
  const [editingAction, setEditingAction] = useState<ExcerptAction | null>(
    null,
  );
  const [draft, setDraft] = useState<string>("");
  const openEditor = useCallback((action: ExcerptAction): void => {
    setDraft(
      action === "deepDive"
        ? (useSettingsStore.getState().deepDiveInstruction ??
            DEFAULT_DEEP_DIVE_INSTRUCTION)
        : (useSettingsStore.getState().webSearchInstruction ??
            DEFAULT_WEB_SEARCH_INSTRUCTION),
    );
    setEditingAction(action);
  }, []);
  const closeEditor = useCallback((): void => {
    setEditingAction(null);
  }, []);
  const handleEditDeepDive = useCallback((): void => {
    openEditor("deepDive");
  }, [openEditor]);
  const handleEditWebSearch = useCallback((): void => {
    openEditor("webSearch");
  }, [openEditor]);
  // A blanked draft is stored as null, which restores the shipped wording rather than sending an empty instruction.
  const saveEditor = useCallback((): void => {
    if (editingAction === "deepDive") setDeepDiveInstruction(draft);
    if (editingAction === "webSearch") setWebSearchInstruction(draft);
    setEditingAction(null);
  }, [draft, editingAction, setDeepDiveInstruction, setWebSearchInstruction]);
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
        {/* Same dialog the rename flow uses: a multiline field over the two actions. */}
        <ConfirmDialog
          visible={editingAction !== null}
          title={editingAction === "webSearch" ? "Web search" : "Deep dive"}
          message={
            editingAction === "webSearch"
              ? "Sent with the excerpt when you tap Web search."
              : "Sent with the excerpt when you tap Deep dive."
          }
          confirmLabel="Save"
          inputValue={draft}
          onChangeInput={setDraft}
          // Short on purpose: an empty multiline field is pinned to one line, so a long placeholder would be clipped.
          inputPlaceholder="Default wording"
          inputMaxLength={EXCERPT_INSTRUCTION_MAX_CHARS}
          onConfirm={saveEditor}
          onCancel={closeEditor}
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
      draft,
      editingAction,
      saveEditor,
      closeEditor,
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
        <Section label="Models">
          <ListRow
            icon={Sparkles}
            label="Default model"
            onPress={handleChangeModel}
            trailing={
              <ValueTrailing value={modelLabel}>
                <ChevronRight size={iconSize.md} color={colors.labelTertiary} />
              </ValueTrailing>
            }
            showDivider={isOnDeviceAvailable}
          />
          {isOnDeviceAvailable ? (
            <ListRow
              icon={Smartphone}
              label="On-device models"
              subtitle={onDeviceSummary}
              onPress={switchToLocalModels}
              trailing={
                <ChevronRight size={iconSize.md} color={colors.labelTertiary} />
              }
              showDivider={false}
            />
          ) : null}
        </Section>
        <Section label="Chat">
          <ListRow
            icon={BookUser}
            label="Memory"
            trailing={
              <Switch
                value={isMemoryEnabled}
                onValueChange={setMemoryEnabled}
              />
            }
          />
          <AnswerNotificationRow />
        </Section>
        <Section label="Text actions">
          <ListRow
            icon={Sparkles}
            label="Deep dive"
            subtitle={deepDiveInstruction === null ? "Default" : "Custom"}
            onPress={handleEditDeepDive}
            trailing={
              <ChevronRight
                size={iconSize.md}
                color={colors.labelTertiary}
                strokeWidth={strokeWidth.bold}
              />
            }
          />
          <ListRow
            icon={Globe}
            label="Web search"
            subtitle={webSearchInstruction === null ? "Default" : "Custom"}
            onPress={handleEditWebSearch}
            trailing={
              <ChevronRight
                size={iconSize.md}
                color={colors.labelTertiary}
                strokeWidth={strokeWidth.bold}
              />
            }
            showDivider={false}
          />
        </Section>
        <Section label="Appearance">
          <View ref={themeRowRef} collapsable={false}>
            <ListRow
              icon={Palette}
              label="Theme"
              onPress={openThemeMenu}
              trailing={
                <ValueTrailing value={THEME_LABELS[themeMode]}>
                  <ChevronsUpDown size={iconSize.md} color={colors.labelTertiary} />
                </ValueTrailing>
              }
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
            icon={Trash2}
            label="Clear all chats"
            destructive
            trailingMeta={
              totalChatBytes > 0 ? formatBytes(totalChatBytes) : "Empty"
            }
            onPress={openChooser}
            showDivider={false}
          />
        </Section>
      </ScrollView>
    </>
  );
}
