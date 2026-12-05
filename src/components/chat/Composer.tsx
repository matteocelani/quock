// Bottom input bar, wired to the chat: draft text and edit mode, the attachment draft, the model's capabilities and the
// send pipeline. What it looks like lives in ComposerView.

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { View } from "react-native";
import { useKeyboardState } from "react-native-keyboard-controller";
import { ComposerView } from "@/components/chat/ComposerView";
import { AttachPanel } from "@/components/chat/AttachSheet";
import { useFieldReturnAfterOverlay } from "@/components/chat/useFieldReturnAfterOverlay";
import { onKeyCommand } from "@/lib/composerIntake/composerIntake";
import { useHaptics } from "@/lib/hooks/useHaptics";
import { useIsStreaming } from "@/modules/chat/hooks/useIsStreaming";
import {
  useHasThinkingCapability,
  useHasToolsCapability,
  useHasVisionCapability,
} from "@/modules/models/hooks/useModelCapabilities";
import { useChatModel } from "@/modules/models/hooks/useChatModel";
import { usePrepareOnDeviceModel } from "@/modules/models/hooks/usePrepareOnDeviceModel";
import { useComposerRestoreStore } from "@/modules/chat/stores/composerRestore.store";
import { useEditMessageStore } from "@/modules/chat/stores/editMessage.store";
import { useSendMessage } from "@/modules/chat/hooks/useSendMessage";
import { useOverlayStore } from "@/lib/stores/overlay.store";
import { useChatComposerModes } from "@/modules/chat/hooks/useChatComposerModes";
import { useComposerImageIntake } from "@/modules/chat/hooks/useComposerImageIntake";
import { applyVisionGate, isTotalTooLarge } from "@/modules/chat/lib/attachmentDraft";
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
  // An edit belongs to its chat: leaving the chat drops it.
  useEffect(() => stopEdit, [chatId, stopEdit]);
  const haptics = useHaptics();
  const isStreaming = useIsStreaming(chatId);
  const { send, abort } = useSendMessage(chatId);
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
  const hasText = text.trim().length > 0;
  // Re-validate against the live model so switching to a non-vision model flips already-attached images to invalid.
  const validatedAttachments = useMemo<UiAttachment[]>(() => applyVisionGate(attachments, hasVision), [attachments, hasVision]);
  const hasInvalidAttachment = useMemo<boolean>(() => validatedAttachments.some((a) => a.status === "invalid"), [validatedAttachments]);
  const hasPreparingAttachment = useMemo<boolean>(() => validatedAttachments.some((a) => a.status === "preparing"), [validatedAttachments]);
  // A single oversized file is caught per tile, but a pile of in-budget ones can still overflow the request and stall the stream.
  const isOverTotal = useMemo<boolean>(() => isTotalTooLarge(validatedAttachments), [validatedAttachments]);
  // Stop mode is a running reply with nothing being edited; an edit sent mid-reply replaces it.
  const isStopMode = isStreaming && !isEditing;
  // A photo still being prepared doesn't hold send back: the send waits for it (see the queued send below).
  const isSendEnabled = hasText && model !== null && (isEditing || (!hasInvalidAttachment && !isOverTotal));
  const [isSendQueued, setIsSendQueued] = useState<boolean>(false);
  // Synchronous double-send gate: `isStreaming` only flips true deep inside the async send (after the DB
  // writes), leaving a window where a second tap would append a duplicate message. This blocks that window.
  const sendingRef = useRef(false);
  const handleSend = useCallback((): void => {
    if (isStopMode) {
      abort();
      return;
    }
    if (editingId !== null) {
      if (!model || !hasText) return;
      haptics.light();
      // Editing ends once the edit is really sent: an older turn asks first, and Cancel keeps the edit in the field.
      onEditSend(editingId, text.trim());
      return;
    }
    if (sendingRef.current || !isSendEnabled) return;
    if (hasPreparingAttachment) {
      haptics.light();
      setIsSendQueued(true);
      return;
    }
    const trimmed = text.trim();
    // Only ship valid tiles over the wire.
    const outgoingAttachments = validatedAttachments.filter((a) => a.status === "ready");
    haptics.light();
    sendingRef.current = true;
    // Think is decided in useSendMessage from the chat's persisted preference (omitted when off → the model decides); the composer only carries the web-search flag.
    void send({
      text: trimmed,
      attachments: outgoingAttachments,
      webSearch: effectiveWebSearch,
      // Clear the draft only once the turn is persisted — a pre-persist failure (no model, DB error) keeps the text recoverable instead of silently losing it.
      onPersisted: () => {
        setText("");
        onClearAttachments();
      },
    })
      .catch((err: unknown) => {
        // Every send failure (incl. a subscription gate) lands as status:'error' with neutral copy — no purchase/
        // upgrade path is surfaced (App Store 3.1.1). warn, not error, so the diagnostic doesn't trigger LogBox.
        console.warn("Composer: send failed", err);
      })
      .finally(() => {
        sendingRef.current = false;
      });
    // Web search is sticky: it stays on across messages (persisted per chat) so iterative searching needs no re-tap.
  }, [
    abort,
    effectiveWebSearch,
    hasText,
    haptics,
    editingId,
    hasPreparingAttachment,
    isSendEnabled,
    isStopMode,
    model,
    onClearAttachments,
    onEditSend,
    send,
    text,
    validatedAttachments,
  ]);
  // A queued send belongs to the chat it was made in.
  useEffect(() => setIsSendQueued(false), [chatId]);
  // Sent while a photo was still being prepared: it goes out once the photo is ready, if it can still be sent then.
  useEffect(() => {
    if (!isSendQueued || hasPreparingAttachment) return;
    setIsSendQueued(false);
    handleSend();
  }, [handleSend, hasPreparingAttachment, isSendQueued]);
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
  // Esc or ⌘. on a hardware keyboard stops the running reply, as the stop button does.
  useEffect(
    () =>
      onKeyCommand((command) => {
        if (command === "stopReply" && isStopMode) abort();
      }),
    [abort, isStopMode],
  );
  // Return sends, but a running reply is only ever stopped by the stop button or the keyboard's stop.
  const handleSubmit = useCallback((): void => {
    if (!isStopMode) handleSend();
  }, [handleSend, isStopMode]);
  // The failed-send toast's Try Again sends what the field holds now, through the same path as Return.
  const submitRef = useRef<() => void>(handleSubmit);
  submitRef.current = handleSubmit;
  const registerSender = useComposerRestoreStore((st) => st.registerSender);
  useEffect(() => registerSender({ chatId, send: () => submitRef.current() }), [chatId, registerSender]);
  return (
    <ComposerView
      text={text}
      onChangeText={setText}
      focusSignal={focusSignal}
      isEditing={isEditing}
      onStopEdit={stopEdit}
      attachments={validatedAttachments}
      isTotalTooLarge={isOverTotal}
      onRemoveAttachment={onRemoveAttachment}
      isAttachOpen={isAttachOpen}
      onToggleAttach={isAttachOpen ? closeAttach : openAttach}
      panel={<AttachPanel visible={isAttachOpen} onClose={closeAttach} onAttach={onAttach} currentCount={attachments.length} chatId={chatId} />}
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
      isStopMode={isStopMode}
      isSendEnabled={isSendEnabled}
      onSend={handleSend}
      onSubmit={handleSubmit}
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
