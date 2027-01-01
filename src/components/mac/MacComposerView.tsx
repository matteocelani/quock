// The composer as the Mac draws it: one card that never moves, the text over a bar of quiet controls, the model beside
// Send because it is a property of the message about to go.

import CircleAlert from "lucide-react-native/icons/circle-alert";
import Paperclip from "lucide-react-native/icons/paperclip";
import X from "lucide-react-native/icons/x";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, View, type LayoutChangeEvent } from "react-native";
import type { ComposerViewProps } from "@/components/chat/composerViewProps";
import { ReadingColumn } from "@/components/layout/ReadingColumn";
import { ScrollEdgeBlur } from "@/components/layout/ScrollEdgeBlur";
import { registerMacCommands, runMacCommand } from "@/components/mac/commandRegistry";
import { MacComposerBar } from "@/components/mac/MacComposerBar";
import { MacComposerChip } from "@/components/mac/MacComposerChip";
import { MacComposerNotice } from "@/components/mac/MacComposerNotice";
import { MacIconButton } from "@/components/mac/MacIconButton";
import { MacJumpButton } from "@/components/mac/MacJumpButton";
import { MacOllamaStatus } from "@/components/mac/MacOllamaStatus";
import { threadKeyCommand } from "@/components/mac/thread/useThreadKeys";
import { isTypedTab } from "@/components/mac/typedTab";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Text } from "@/components/ui/Text";
import { TextField } from "@/components/ui/TextField";
import { macComposer } from "@/lib/design/tokens/components/mac";
import { opacity, zLayer } from "@/lib/design/tokens/foundation";
import { useDevice } from "@/lib/device/DeviceProvider";
import type { MacControlHandle } from "@/lib/mac/MacControl";
import { MacKeys, type MacKey } from "@/lib/mac/MacKeys";
import { useMacTextScale } from "@/lib/stores/macPrefs.store";
import { isMainHeld, useMacWindowStore } from "@/lib/stores/macWindow.store";
import { useOverlayStore } from "@/lib/stores/overlay.store";
import { useShellStore } from "@/lib/stores/shell.store";
import type { ChatId } from "@/lib/types/ids";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { useAttachFiles } from "@/modules/chat/hooks/useAttachFiles";
import { useSendBlock } from "@/modules/chat/hooks/useSendBlock";
import { keepFilesWhile } from "@/modules/chat/lib/attachmentFiles";
import { TOTAL_TOO_LARGE_TEXT } from "@/modules/chat/lib/attachmentLabel";
import type { UiAttachment } from "@/modules/chat/types";
import { useChatModel } from "@/modules/models/hooks/useChatModel";

const CARD = macComposer;
// Page Up and Page Down move the thread even from here, as in Messages.
const PAGE_KEYS: readonly MacKey[] = ["pageUp", "pageDown"];
const EDIT_KEYS: readonly MacKey[] = ["escape", ...PAGE_KEYS];
const EMPTY_KEYS: readonly MacKey[] = ["up", ...PAGE_KEYS];

export interface MacComposerViewProps extends ComposerViewProps {
  chatId: ChatId;
  onAttach: (file: UiAttachment) => boolean;
}

// design: 10-window.mac.html#Mac · Home · typing
// design: 10-window.mac.html#Mac · Home · drop files
export function MacComposerView({
  chatId,
  onAttach,
  text,
  onChangeText,
  focusSignal = 0,
  isEditing,
  onStopEdit,
  attachments,
  isTotalTooLarge,
  onRemoveAttachment,
  hasWebSearch,
  isSearchOn,
  onToggleSearch,
  isStopMode,
  isSendEnabled,
  onSend,
  onSubmit,
  shouldShowDisclaimer,
  isDropTarget = false,
  onHeightChange,
  isJumpToLatestVisible = false,
  onJumpToLatest,
  cardRef,
  onFieldFocusChange,
  isDisabled = false,
}: MacComposerViewProps): React.ReactElement {
  const colors = useThemeColors();
  const { sidebar } = useDevice();
  const scale = useMacTextScale();
  const { model, pinnedName, setForCurrentChat } = useChatModel(chatId);
  const sendBlock = useSendBlock(chatId);
  const modelRef = useRef<MacControlHandle>(null);
  const openModelMenu = useCallback((): void => modelRef.current?.openMenu(), []);
  const { pickFiles } = useAttachFiles({ onAttach, currentCount: attachments.length });
  const attach = useCallback((): void => {
    keepFilesWhile(pickFiles()).catch((err: unknown) => {
      console.warn("MacComposerView: the file panel failed", err);
    });
  }, [pickFiles]);
  useEffect(
    () =>
      registerMacCommands((id) => {
        if (id === "attachFiles") attach();
        else if (id === "openModelMenu") openModelMenu();
        else if (id === "stop" && isStopMode) onSend();
        else return false;
        return true;
      }),
    [attach, isStopMode, onSend, openModelMenu],
  );
  // The caret waits in the composer of every chat that opens, unless the keyboard is walking the sidebar.
  const [ownSignal, setOwnSignal] = useState<number>(0);
  const takeFocus = useCallback((): void => setOwnSignal((n) => n + 1), []);
  useEffect(() => {
    if (useMacWindowStore.getState().sidebarFocus === null) takeFocus();
  }, [chatId, takeFocus]);
  useEffect(
    () =>
      useMacWindowStore.subscribe((next, last) => {
        // A sheet that opened before the composer ever had the caret has nothing to give it back to.
        const isSheetGone = isMainHeld(last) && !isMainHeld(next) && next.sidebarFocus === null && next.frontWindow === "main";
        if (next.composerFocus !== last.composerFocus || isSheetGone) takeFocus();
      }),
    [takeFocus],
  );
  const typedText = useMacWindowStore((s) => s.typedText);
  const takeTypedText = useMacWindowStore((s) => s.takeTypedText);
  useEffect(() => {
    if (typedText === "") return;
    onChangeText(text + typedText);
    takeTypedText();
  }, [onChangeText, takeTypedText, text, typedText]);
  const focusChatSearch = useShellStore((s) => s.focusChatSearch);
  const changeText = (next: string): void => {
    if (!isTypedTab(text, next)) onChangeText(next);
    else if (!sidebar.isHidden) focusChatSearch();
  };
  const setComposerTop = useMacWindowStore((s) => s.setComposerTop);
  const setOverThread = useMacWindowStore((s) => s.setOverThread);
  const [dockTop, setDockTop] = useState<number>(0);
  const handleDockLayout = useCallback(
    (e: LayoutChangeEvent): void => {
      const top = Math.round(e.nativeEvent.layout.height) + CARD.bottom;
      setDockTop(top);
      onHeightChange?.(top + CARD.threadGap);
    },
    [onHeightChange],
  );
  useEffect(() => {
    setComposerTop(dockTop + (dockTop > 0 && isJumpToLatestVisible ? CARD.jump.size + CARD.jump.gap : 0));
    return (): void => setComposerTop(0);
  }, [dockTop, isJumpToLatestVisible, setComposerTop]);
  // The note under the composer is there while the chat is empty.
  useEffect(() => setOverThread(!shouldShowDisclaimer), [setOverThread, shouldShowDisclaimer]);
  const openPhoto = useOverlayStore((s) => s.openPhoto);
  const openPicture = ({ uri, filename }: UiAttachment): void => {
    const siblings = attachments.filter(({ mimeType, status }) => mimeType?.startsWith("image/") === true && status !== "invalid");
    openPhoto({ uri, filename, sentAt: Date.now(), siblings });
  };
  const handleKey = (key: MacKey): void => {
    if (key === "escape") onStopEdit();
    else if (key === "up") runMacCommand("editLast");
    else runMacCommand(threadKeyCommand(key));
  };
  const fontSize = Math.round(CARD.text.fontSize * scale);
  const lineHeight = Math.round(CARD.text.lineHeight * scale);
  const sink = CARD.text.sink * scale;
  const modelName = model?.name ?? (sendBlock?.reason === "modelMissing" ? null : pinnedName) ?? null;
  const keys = isEditing ? EDIT_KEYS : text === "" ? EMPTY_KEYS : PAGE_KEYS;
  return (
    <>
      <ScrollEdgeBlur
        edge="bottom"
        variant="fade"
        height={CARD.fadeBottom}
        intensity={0}
        fade={{ color: colors.macContent, height: CARD.fadeBottom, solid: CARD.bottom }}
      />
      <View
        className="absolute left-0 right-0"
        style={{ bottom: CARD.bottom, zIndex: zLayer.composer, ...(isDisabled ? { opacity: opacity.disabled } : null) }}
        onLayout={handleDockLayout}
        pointerEvents="box-none"
      >
        <ReadingColumn surface="composer">
          {isJumpToLatestVisible && onJumpToLatest !== undefined ? <MacJumpButton onPress={onJumpToLatest} /> : null}
          <View style={{ gap: CARD.noticeGap }}>
            {sidebar.isHidden ? <MacOllamaStatus isFloating /> : null}
            <MacComposerNotice block={isDisabled ? null : sendBlock} onUseModel={setForCurrentChat} onOpenModelMenu={openModelMenu} />
            <View
              ref={cardRef}
              className="border-separator bg-mac-composer"
              style={{ borderRadius: CARD.radius, borderWidth: StyleSheet.hairlineWidth, padding: CARD.edge - StyleSheet.hairlineWidth, boxShadow: CARD.shadow }}
              testID="composer-card"
            >
              {/* design: 20-conversation.mac.html#Mac · Conversation · editing */}
              {isEditing ? (
                <HStack style={{ paddingTop: CARD.strip.padTop, paddingHorizontal: CARD.strip.padX, gap: CARD.strip.gap }}>
                  <Text variant="callout" weight="semibold" tone="muted" className="flex-1">Editing message</Text>
                  <MacIconButton icon={X} label="Stop editing" tooltip="Stop editing (Esc)" onPress={onStopEdit} testID="composer-stop-edit" />
                </HStack>
              ) : null}
              {attachments.length > 0 ? (
                <HStack isWrapping style={{ gap: CARD.chips.gap, paddingTop: CARD.chips.pad, paddingHorizontal: CARD.chips.pad }}>
                  {attachments.map((file) => (
                    <MacComposerChip key={file.id} attachment={file} onRemove={onRemoveAttachment} onOpen={openPicture} />
                  ))}
                </HStack>
              ) : null}
              {isTotalTooLarge ? (
                <HStack style={{ gap: CARD.strip.gap, paddingTop: CARD.strip.padTop, paddingHorizontal: CARD.strip.padX }}>
                  <Icon icon={CircleAlert} size={CARD.control.glyph} tone="destructive" />
                  <Text variant="callout" className="flex-1">{TOTAL_TOO_LARGE_TEXT}</Text>
                </HStack>
              ) : null}
              <MacKeys
                keys={keys}
                onKey={handleKey}
                style={{ paddingTop: CARD.text.padTop - sink, paddingHorizontal: CARD.text.padX, paddingBottom: CARD.text.padBottom + sink }}
              >
                <View className={isDropTarget ? "opacity-0" : undefined}>
                  <TextField
                    value={text}
                    focusSignal={focusSignal + ownSignal}
                    onChangeText={changeText}
                    onSubmit={onSubmit}
                    onFocus={(): void => onFieldFocusChange?.(true)}
                    onBlur={(): void => onFieldFocusChange?.(false)}
                    placeholder="Ask anything"
                    accessibilityLabel="Message"
                    isMultiline
                    maxLines={CARD.maxLines}
                    lineHeight={lineHeight}
                    paddingY={0}
                    testID="composer-input"
                    containerClassName="self-stretch"
                    inputStyle={{ fontSize, lineHeight, color: colors.foreground }}
                  />
                </View>
                {isDropTarget ? (
                  <HStack
                    className="absolute left-0 right-0"
                    style={{ top: CARD.text.padTop, paddingHorizontal: CARD.text.padX, height: lineHeight, gap: CARD.drop.gap }}
                  >
                    <Icon icon={Paperclip} size={CARD.drop.glyph} tone="accent" />
                    <Text tone="accent" weight="medium" style={{ fontSize, lineHeight }}>Drop to attach</Text>
                  </HStack>
                ) : null}
              </MacKeys>
              <MacComposerBar
                chatId={chatId}
                modelRef={modelRef}
                model={model}
                modelName={modelName}
                onPickModel={setForCurrentChat}
                onAttach={attach}
                hasWebSearch={hasWebSearch}
                isSearchOn={isSearchOn}
                onToggleSearch={onToggleSearch}
                isStopMode={isStopMode}
                isSendEnabled={isSendEnabled}
                onSend={onSend}
              />
              {isDropTarget ? (
                <View
                  pointerEvents="none"
                  className="absolute border-primary"
                  style={{ inset: -StyleSheet.hairlineWidth, borderWidth: CARD.drop.ring, borderRadius: CARD.drop.radius }}
                />
              ) : null}
            </View>
          </View>
        </ReadingColumn>
      </View>
      {shouldShowDisclaimer ? (
        <View pointerEvents="none" className="absolute left-0 right-0 items-center" style={{ bottom: CARD.noteBottom, zIndex: zLayer.composer }}>
          <Text variant="subhead" tone="muted">Quock can make mistakes. Check important info.</Text>
        </View>
      ) : null}
    </>
  );
}
