// Bottom input bar, wired to the chat: draft text and edit mode, the attachment draft, the model's capabilities and the
// send pipeline. What it looks like lives in ComposerView.

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { View } from "react-native";
import { useKeyboardState } from "react-native-keyboard-controller";
import { ComposerView } from "@/components/chat/ComposerView";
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
import { useShellStore } from "@/lib/stores/shell.store";
import { useChatComposerModes } from "@/modules/chat/hooks/useChatComposerModes";
import { useComposerImageIntake } from "@/modules/chat/hooks/useComposerImageIntake";
import { useComposerSend } from "@/modules/chat/hooks/useComposerSend";
import { applyVisionGate } from "@/modules/chat/lib/attachmentDraft";
import type { ChatId, MessageId } from "@/lib/types/ids";
import type { UiAttachment } from "@/modules/chat/types";

// How long the keyboard takes to finish moving the card.
const KEYBOARD_SETTLE_MS = 400;

export interface ComposerProps {
  chatId: ChatId;
  attachments: UiAttachment[];
  // Remove by STABLE id (not index): idempotent against RN Pressable double-fire and immune to stale-index
  // wrong-item removal during re-renders. UiAttachment.id already exists as the React list key below.
  onRemoveAttachment: (id: string) => void;
  onAttach: (file: UiAttachment) => void;
  // Sends an edited user message: the thread is rewritten from that turn. The owner stops the edit once it is sent.
  onEditSend: (messageId: MessageId, content: string) => void;
  // The one-line disclaimer sits under the composer on Home only.
  shouldShowDisclaimer?: boolean;
  // Clears all in-flight attachments once they've been handed to the send pipeline.
  onClearAttachments: () => void;
  // Reports the composer's measured resting height so the list can pad/scroll exactly clear of it — the bar grows with attachment + active-mode chip rows, and a stale inset leaves the last message (and the scroll-to-bottom button) trapped behind it.
  onHeightChange?: (height: number) => void;
  // How far the field has grown past one line (Home keeps its hero in place while the text grows).
  onFieldGrowthChange?: (growth: number) => void;
  // The scroll-to-latest button is hosted here (not in the list) so it rides the composer's keyboard lift; the list reports visibility and owns the scroll action.
  isJumpToLatestVisible?: boolean;
  onJumpToLatest?: () => void;
  // Text already in the field when it mounts.
  initialText?: string;
}

export function Composer({
  chatId,
  attachments,
  onAttach,
  onEditSend,
  shouldShowDisclaimer = false,
  onRemoveAttachment,
  onClearAttachments,
  onHeightChange,
  onFieldGrowthChange,
  isJumpToLatestVisible,
  onJumpToLatest,
  initialText = "",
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
  const wasEditingRef = useRef<boolean>(false);
  const [focusSignal, setFocusSignal] = useState<number>(0);
  useEffect(() => {
    if (editingId !== null) {
      if (!wasEditingRef.current) draftRef.current = textRef.current;
      wasEditingRef.current = true;
      setText(editingContent);
      setFocusSignal((n) => n + 1);
    } else if (wasEditingRef.current) {
      wasEditingRef.current = false;
      setText(draftRef.current);
    }
  }, [editingId, editingContent]);
  // A send that failed before streaming hands its text back here; a draft typed since stays ahead of it.
  const restoreText = useComposerRestoreStore((st) => (st.pending?.chatId === chatId ? st.pending.text : null));
  const takeRestore = useComposerRestoreStore((st) => st.take);
  useEffect(() => {
    if (restoreText === null) return;
    const restored = takeRestore(chatId);
    if (restored === null) return;
    setText((current) => (current.trim().length > 0 ? `${restored.text}\n${current}` : restored.text));
    restored.attachments?.forEach(onAttach);
  }, [chatId, onAttach, restoreText, takeRestore]);
  // The header swaps its profile orb for More | New chat as soon as anything is in the field.
  const setDraft = useShellStore((st) => st.setDraft);
  const hasDraft = text.length > 0 || attachments.length > 0;
  useEffect(() => {
    setDraft(chatId, hasDraft);
  }, [chatId, hasDraft, setDraft]);
  useEffect(() => () => setDraft(chatId, false), [chatId, setDraft]);
  // An edit belongs to its chat: leaving the chat drops it.
  useEffect(() => stopEdit, [chatId, stopEdit]);
  const { model } = useChatModel(chatId);
  usePrepareOnDeviceModel(model?.name);
  const hasVision = useHasVisionCapability(model?.name);
  // With no model yet the Search pill keeps its state, so picking a model does not silently change it.
  const hasWebSearch = useHasToolsCapability(model?.name) || model === null;
  const hasThinking = useHasThinkingCapability(model?.name);
  const [cardHeight, setCardHeight] = useState<number>(0);
  // Search and Thinking are pill toggles, each persisted per chat (DB-backed via useChatComposerModes) so a chat keeps its own setting across switches and restarts. Capability gates what shows; the persisted preference is kept, just inert under a model without the capability.
  const { webSearchEnabled, setWebSearchEnabled, thinkEnabled, setThinkEnabled } = useChatComposerModes(chatId);
  const effectiveWebSearch = webSearchEnabled && hasWebSearch;
  const isAttachOpen = useOverlayStore((s) => s.open?.kind === "attach");
  const openAttach = useOverlayStore((s) => s.openAttach);
  const closeOverlay = useOverlayStore((s) => s.close);
  const closeAttach = useCallback((): void => closeOverlay("attach"), [closeOverlay]);
  const openPicker = useOverlayStore((s) => s.openModelPicker);
  const openModelPicker = useCallback((): void => openPicker("current"), [openPicker]);
  // Re-validate against the live model so switching to a non-vision model flips already-attached images to invalid.
  const validatedAttachments = useMemo<UiAttachment[]>(() => applyVisionGate(attachments, hasVision), [attachments, hasVision]);
  // A sent turn takes the + panel down with its draft, or the panel would sit over the reply that streams in.
  const handleSent = useCallback((): void => {
    onClearAttachments();
    closeAttach();
  }, [closeAttach, onClearAttachments]);
  const composerSend = useComposerSend({
    chatId,
    text,
    setText,
    editingId,
    hasModel: model !== null,
    attachments: validatedAttachments,
    isWebSearchOn: effectiveWebSearch,
    onEditSend,
    onClearAttachments: handleSent,
  });
  const { isDropTarget, measureCard, setFieldFocused } = useComposerImageIntake({ onAttach, currentCount: attachments.length });
  const noteFieldFocus = useFieldReturnAfterOverlay(useCallback((): void => setFocusSignal((n) => n + 1), []));
  const handleFieldFocusChange = useCallback(
    (isFocused: boolean): void => {
      noteFieldFocus(isFocused);
      setFieldFocused(isFocused);
    },
    [noteFieldFocus, setFieldFocused],
  );
  const cardRef = useRef<View>(null);
  const isKeyboardVisible = useKeyboardState((st) => st.isVisible);
  // The card moves with the keyboard without a layout event of its own, so the drop region is measured once it has settled.
  useEffect(() => {
    const timer = setTimeout(() => measureCard(cardRef.current), KEYBOARD_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [isKeyboardVisible, cardHeight, measureCard]);
  return (
    <ComposerView
      text={text}
      onChangeText={setText}
      focusSignal={focusSignal}
      isEditing={isEditing}
      onStopEdit={stopEdit}
      attachments={validatedAttachments}
      isTotalTooLarge={composerSend.isOverTotal}
      onRemoveAttachment={onRemoveAttachment}
      isAttachOpen={isAttachOpen}
      onToggleAttach={isAttachOpen ? closeAttach : openAttach}
      panel={<AttachPanel isOpen={isAttachOpen} onClose={closeAttach} onAttach={onAttach} currentCount={attachments.length} chatId={chatId} />}
      hasWebSearch={hasWebSearch}
      isSearchOn={webSearchEnabled}
      onToggleSearch={(): void => {
        setWebSearchEnabled(!webSearchEnabled);
      }}
      hasThinking={hasThinking}
      isThinkingOn={thinkEnabled}
      onToggleThinking={(): void => {
        setThinkEnabled(!thinkEnabled);
      }}
      isStopMode={composerSend.isStopMode}
      isSendEnabled={composerSend.isSendEnabled}
      onSend={composerSend.send}
      onSubmit={composerSend.submit}
      cardRef={cardRef}
      onFieldFocusChange={handleFieldFocusChange}
      isModelMissing={!model}
      onPickModel={openModelPicker}
      shouldShowDisclaimer={shouldShowDisclaimer}
      isDropTarget={isDropTarget}
      {...(onHeightChange !== undefined ? { onHeightChange } : {})}
      {...(onFieldGrowthChange !== undefined ? { onFieldGrowthChange } : {})}
      {...(isJumpToLatestVisible !== undefined ? { isJumpToLatestVisible } : {})}
      {...(onJumpToLatest !== undefined ? { onJumpToLatest } : {})}
      onCardHeightChange={setCardHeight}
      cardHeight={cardHeight}
    />
  );
}
