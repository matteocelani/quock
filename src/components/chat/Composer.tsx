// Bottom input bar, wired to the chat: draft text and edit mode, the attachment draft, the model's capabilities and the
// send pipeline. What it looks like lives in ComposerView.

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { View } from "react-native";
import { ComposerView } from "@/components/chat/ComposerView";
import type { ComposerViewProps } from "@/components/chat/composerViewProps";
import { MacComposerView } from "@/components/mac/MacComposerView";
import { AttachPanel } from "@/components/chat/AttachSheet";
import { useFieldReturnAfterOverlay } from "@/components/chat/useFieldReturnAfterOverlay";
import {
  useHasThinkingCapability,
  useHasToolsCapability,
  useHasVisionCapability,
} from "@/modules/models/hooks/useModelCapabilities";
import { useChatModel } from "@/modules/models/hooks/useChatModel";
import { usePrepareOnDeviceModel } from "@/modules/models/hooks/usePrepareOnDeviceModel";
import { useComposerRestoreStore } from "@/modules/chat/stores/composerRestore.store";
import { useEditMessageStore } from "@/modules/chat/stores/editMessage.store";
import { useOverlayStore } from "@/lib/stores/overlay.store";
import { useDevice } from "@/lib/device/DeviceProvider";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import { useSettledKeyboard } from "@/lib/device/settledKeyboard";
import { useChatComposerModes } from "@/modules/chat/hooks/useChatComposerModes";
import { useSendBlock } from "@/modules/chat/hooks/useSendBlock";
import { useKeptDraft } from "@/modules/chat/hooks/useKeptDraft";
import { useReadChatAhead } from "@/modules/chat/hooks/useReadChatAhead";
import { useComposerImageIntake } from "@/modules/chat/hooks/useComposerImageIntake";
import { useComposerSend } from "@/modules/chat/hooks/useComposerSend";
import { useEditTray } from "@/modules/chat/hooks/useEditTray";
import { applyVisionGate } from "@/modules/chat/lib/attachmentDraft";
import { COMPOSER_KEYBOARD_SETTLE_MS } from "@/modules/chat/constants";
import type { ChatId, MessageId } from "@/lib/types/ids";
import type { AddedFiles, UiAttachment } from "@/modules/chat/types";

export interface ComposerProps {
  chatId: ChatId;
  attachments: UiAttachment[];
  // Remove by STABLE id (not index): idempotent against RN Pressable double-fire and immune to stale-index
  // wrong-item removal during re-renders. UiAttachment.id already exists as the React list key below.
  onRemoveAttachment: (id: string) => void;
  onAttach: (file: UiAttachment, isReturning?: boolean) => boolean;
  // Sends an edited user message: the thread is rewritten from that turn. The owner stops the edit once it is sent.
  onEditSend: (messageId: MessageId, content: string, added?: AddedFiles) => void;
  // The one-line disclaimer sits under the composer on Home only.
  shouldShowDisclaimer?: boolean;
  // Clears all in-flight attachments once they've been handed to the send pipeline.
  onClearAttachments: () => void;
  // Reports the composer's measured resting height so the list can pad/scroll exactly clear of it — the bar grows with attachment + active-mode chip rows, and a stale inset leaves the last message (and the scroll-to-bottom button) trapped behind it.
  onHeightChange?: (height: number) => void;
  // How far the field has grown past one line (Home keeps its hero in place while the text grows).
  onFieldGrowthChange?: (growth: number) => void;
  onDisclaimerHeightChange?: (height: number) => void;
  // The scroll-to-latest button is hosted here (not in the list) so it rides the composer's keyboard lift; the list reports visibility and owns the scroll action.
  isJumpToLatestVisible?: boolean;
  onJumpToLatest?: () => void;
  // Text already in the field when it mounts.
  initialText?: string;
  // Where the unsent message is kept while another chat is open (Mac).
  draftKey?: string;
  // A chat that failed to load: the card dims and its glass controls go disabled.
  isDisabled?: boolean;
}

// Memoized: the screen around it renders at every step of a reply, and nothing here follows the reply's text.
export const Composer = React.memo(function Composer({
  chatId,
  attachments,
  onAttach,
  onEditSend,
  shouldShowDisclaimer = false,
  onRemoveAttachment,
  onClearAttachments,
  onHeightChange,
  onFieldGrowthChange,
  onDisclaimerHeightChange,
  isJumpToLatestVisible,
  onJumpToLatest,
  initialText = "",
  draftKey,
  isDisabled = false,
}: ComposerProps): React.ReactElement {
  const [text, setText] = useState<string>(initialText);
  // Edit mode: the message comes back into the field; stopping or sending puts the draft that was there back.
  const editing = useEditMessageStore((st) => st.editing);
  const stopEdit = useEditMessageStore((st) => st.stopEdit);
  const editingId = editing !== null && editing.chatId === chatId ? editing.messageId : null;
  const isEditing = editingId !== null;
  const editingContent = editing?.content ?? "";
  const textRef = useRef<string>("");
  textRef.current = text;
  const draftRef = useRef<string>("");
  const hasBeenEditingRef = useRef<boolean>(false);
  const [focusSignal, setFocusSignal] = useState<number>(0);
  useEffect(() => {
    if (editingId !== null) {
      if (!hasBeenEditingRef.current) draftRef.current = textRef.current;
      hasBeenEditingRef.current = true;
      setText(editingContent);
      setFocusSignal((n) => n + 1);
    } else if (hasBeenEditingRef.current) {
      hasBeenEditingRef.current = false;
      setText(draftRef.current);
    }
  }, [editingId, editingContent]);
  const { tray, keptBytes, count, attach, remove, take } = useEditTray({ chatId, editingId, attachments, onAttach, onRemoveAttachment });
  // A send that failed before streaming hands its text back here; a draft typed since stays ahead of it.
  const restoreText = useComposerRestoreStore((st) => (st.pending?.chatId === chatId ? st.pending.text : null));
  const takeRestore = useComposerRestoreStore((st) => st.take);
  useEffect(() => {
    if (restoreText === null) return;
    const restored = takeRestore(chatId);
    if (restored === null) return;
    // Files alone come back from a failed edit.
    if (restored.text !== "") setText((current) => (current.trim().length > 0 ? `${restored.text}\n${current}` : restored.text));
    const isOfThisEdit = restored.editedId !== undefined && restored.editedId === editingId;
    restored.attachments?.forEach((file) => (isOfThisEdit ? attach : onAttach)(file, true));
  }, [attach, chatId, editingId, onAttach, restoreText, takeRestore]);
  useKeptDraft({ draftKey, text, setText, attachments, onAttach, onClearAttachments, isEditing });
  // An edit belongs to its chat: leaving the chat drops it.
  useEffect(() => stopEdit, [chatId, stopEdit]);
  const { model } = useChatModel(chatId);
  usePrepareOnDeviceModel(model?.name);
  const [isFieldFocused, setIsFieldFocused] = useState<boolean>(false);
  // An edited message follows only the turns before it, so the whole chat is not what it will need.
  useReadChatAhead(chatId, isFieldFocused && !isEditing);
  const hasVision = useHasVisionCapability(model?.name);
  // With no model yet the Search pill keeps its state, so picking a model does not silently change it.
  const hasWebSearch = useHasToolsCapability(model?.name) || model === null;
  const hasThinking = useHasThinkingCapability(model?.name);
  const [cardHeight, setCardHeight] = useState<number>(0);
  // Capability gates what shows; the per-chat preference is kept, inert under a model without the capability,
  // so switching back to a capable model restores it.
  const { webSearchEnabled, setWebSearchEnabled, thinkEnabled, setThinkEnabled } = useChatComposerModes(chatId, model?.name);
  const effectiveWebSearch = webSearchEnabled && hasWebSearch;
  const isAttachOpen = useOverlayStore((s) => s.open?.kind === "attach");
  const openAttach = useOverlayStore((s) => s.openAttach);
  const closeOverlay = useOverlayStore((s) => s.close);
  const closeAttach = useCallback((): void => closeOverlay("attach"), [closeOverlay]);
  const openPicker = useOverlayStore((s) => s.openModelPicker);
  const openModelPicker = useCallback((): void => openPicker("current"), [openPicker]);
  // Re-validate against the live model so switching to a non-vision model flips already-attached images to invalid.
  const validatedAttachments = useMemo<UiAttachment[]>(() => applyVisionGate(tray, hasVision), [tray, hasVision]);
  // A sent turn takes the + panel down with its draft, or the panel would sit over the reply that streams in.
  const handleSent = useCallback((): void => {
    onClearAttachments();
    closeAttach();
  }, [closeAttach, onClearAttachments]);
  // Always null off the Mac.
  const sendBlock = useSendBlock(chatId);
  const composerSend = useComposerSend({
    chatId,
    text,
    setText,
    editingId,
    hasModel: model !== null && sendBlock === null,
    attachments: validatedAttachments,
    keptBytes,
    isWebSearchOn: effectiveWebSearch,
    onEditSend,
    onClearAttachments: handleSent,
    onTakeAttachments: take,
    draftKey,
  });
  const { isDropTarget, measureCard, setFieldFocused } = useComposerImageIntake({ onAttach: attach, currentCount: count });
  const noteFieldFocus = useFieldReturnAfterOverlay(useCallback((): void => setFocusSignal((n) => n + 1), []));
  const handleFieldFocusChange = useCallback(
    (isFocused: boolean): void => {
      noteFieldFocus(isFocused);
      setFieldFocused(isFocused);
      setIsFieldFocused(isFocused);
    },
    [noteFieldFocus, setFieldFocused],
  );
  const cardRef = useRef<View>(null);
  const isKeyboardVisible = useSettledKeyboard((st) => st.isVisible);
  const { pane, window } = useDevice();
  // The card moves with the keyboard, the window and the sidebar without a layout event of its own, so the drop region is
  // measured once they have settled.
  useEffect(() => {
    const timer = setTimeout(() => measureCard(cardRef.current), COMPOSER_KEYBOARD_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [isKeyboardVisible, cardHeight, measureCard, pane.x, pane.width, window.height]);
  const view: ComposerViewProps = {
    text,
    onChangeText: setText,
    focusSignal,
    isEditing,
    onStopEdit: stopEdit,
    attachments: validatedAttachments,
    isTotalTooLarge: composerSend.isOverTotal,
    onRemoveAttachment: remove,
    isAttachOpen,
    onToggleAttach: isAttachOpen ? closeAttach : openAttach,
    panel: (room): React.ReactNode => IS_MAC_BUILD ? null : (
      <AttachPanel room={room} isOpen={isAttachOpen} onClose={closeAttach} onAttach={attach} currentCount={count} chatId={chatId} isDisabled={isDisabled} />
    ),
    hasWebSearch,
    isSearchOn: webSearchEnabled,
    onToggleSearch: (): void => setWebSearchEnabled(!webSearchEnabled),
    hasThinking,
    isThinkingOn: thinkEnabled,
    onToggleThinking: (): void => setThinkEnabled(!thinkEnabled),
    isStopMode: composerSend.isStopMode,
    isSendEnabled: composerSend.isSendEnabled,
    onSend: composerSend.send,
    onSubmit: composerSend.submit,
    cardRef,
    onFieldFocusChange: handleFieldFocusChange,
    isModelMissing: !model,
    onPickModel: openModelPicker,
    shouldShowDisclaimer,
    isDropTarget,
    ...(onHeightChange !== undefined ? { onHeightChange } : {}),
    ...(onFieldGrowthChange !== undefined ? { onFieldGrowthChange } : {}),
    ...(onDisclaimerHeightChange !== undefined ? { onDisclaimerHeightChange } : {}),
    ...(isJumpToLatestVisible !== undefined ? { isJumpToLatestVisible } : {}),
    ...(onJumpToLatest !== undefined ? { onJumpToLatest } : {}),
    onCardHeightChange: setCardHeight,
    cardHeight,
    isDisabled,
  };
  return IS_MAC_BUILD ? <MacComposerView {...view} chatId={chatId} onAttach={attach} /> : <ComposerView {...view} />;
});
