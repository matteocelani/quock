// The composer's send button and Return key: send the draft, send an edit, or stop the running reply. Owns the
// double-send gate, the send queued behind a photo still being prepared, and the hardware keyboard's stop.

import { useIsFocused } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { onKeyCommand } from "@/modules/chat/lib/composerIntake";
import { sendFailedToast } from "@/lib/hooks/toastCatalog";
import { dismissNewest } from "@/lib/hooks/useDismissable";
import { useHaptics } from "@/lib/hooks/useHaptics";
import { useToast } from "@/lib/hooks/useToast";
import type { ChatId, MessageId } from "@/lib/types/ids";
import { useIsStreaming } from "@/modules/chat/hooks/useIsStreaming";
import { useSendMessage } from "@/modules/chat/hooks/useSendMessage";
import { keepFilesWhile } from "@/modules/chat/lib/attachmentFiles";
import { isTotalTooLarge } from "@/modules/chat/lib/attachmentDraft";
import { hasPendingRewrite, useHasPendingRewrite } from "@/modules/chat/stores/chatBusy.store";
import { useComposerRestoreStore } from "@/modules/chat/stores/composerRestore.store";
import type { UiAttachment } from "@/modules/chat/types";

export interface UseComposerSendArgs {
  chatId: ChatId;
  text: string;
  // Called with "" once the turn is persisted, so a send that fails earlier keeps the draft.
  setText: (text: string) => void;
  // The message being edited in the field, or null.
  editingId: MessageId | null;
  hasModel: boolean;
  // Already checked against the model (applyVisionGate): an invalid tile holds the send back.
  attachments: readonly UiAttachment[];
  isWebSearchOn: boolean;
  onEditSend: (messageId: MessageId, content: string) => void;
  onClearAttachments: () => void;
}

export interface ComposerSend {
  // A running reply with nothing being edited: the button stops it.
  isStopMode: boolean;
  isSendEnabled: boolean;
  // The files together overflow the request, though each one fits.
  isOverTotal: boolean;
  // The send button: stops a running reply, otherwise sends.
  send: () => void;
  // Return: sends, but never stops a reply.
  submit: () => void;
}

export function useComposerSend({
  chatId,
  text,
  setText,
  editingId,
  hasModel,
  attachments,
  isWebSearchOn,
  onEditSend,
  onClearAttachments,
}: UseComposerSendArgs): ComposerSend {
  const haptics = useHaptics();
  const toast = useToast();
  const isStreaming = useIsStreaming(chatId);
  const { send: sendMessage, abort } = useSendMessage(chatId);
  const isEditing = editingId !== null;
  const hasText = text.trim().length > 0;
  const hasInvalidAttachment = useMemo<boolean>(() => attachments.some((a) => a.status === "invalid"), [attachments]);
  const hasPreparingAttachment = useMemo<boolean>(() => attachments.some((a) => a.status === "preparing"), [attachments]);
  const isOverTotal = useMemo<boolean>(() => isTotalTooLarge(attachments), [attachments]);
  const isStopMode = isStreaming && !isEditing;
  // The conversation's busy rule: a new turn would race the row a starting Continue resumes or a branch copies.
  const isRewritePending = useHasPendingRewrite(chatId);
  // A photo still being prepared doesn't hold send back: the send waits for it (see the queued send below).
  const isSendEnabled = hasText && hasModel && (isEditing || (!hasInvalidAttachment && !isOverTotal));
  const [isSendQueued, setIsSendQueued] = useState<boolean>(false);
  // `isStreaming` flips only deep inside the async send, after the DB writes; a second tap in that window would append
  // a duplicate turn.
  const isSendingRef = useRef<boolean>(false);
  const send = useCallback((): void => {
    if (isStopMode) {
      abort();
      return;
    }
    if (editingId !== null) {
      if (!hasModel || !hasText) return;
      haptics.light();
      // Editing ends once the edit is really sent: an older turn asks first, and Cancel keeps the edit in the field.
      onEditSend(editingId, text.trim());
      return;
    }
    if (isSendingRef.current || !isSendEnabled || hasPendingRewrite(chatId)) return;
    if (hasPreparingAttachment) {
      haptics.light();
      setIsSendQueued(true);
      return;
    }
    haptics.light();
    isSendingRef.current = true;
    let isPersisted = false;
    // Thinking is decided in useSendMessage from the chat's own preference; web search is sticky across messages.
    // Leaving the chat drops the tiles, so their files are held until the rows name them, not for the whole reply.
    let endHold = (): void => undefined;
    const isStored = new Promise<void>((resolve) => {
      endHold = resolve;
    });
    const sending = sendMessage({
      text: text.trim(),
      attachments: attachments.filter((a) => a.status === "ready"),
      webSearch: isWebSearchOn,
      onPersisted: () => {
        isPersisted = true;
        setText("");
        onClearAttachments();
        endHold();
      },
    });
    void keepFilesWhile(Promise.race([isStored, sending]));
    void sending
      .catch((err: unknown) => {
        // A persisted turn shows its failure on the row; one that never landed (its chat deleted) has no row, so say it.
        console.warn("useComposerSend: send failed", err);
        if (!isPersisted) toast(sendFailedToast((): void => useComposerRestoreStore.getState().sendAgain(chatId)));
      })
      .finally(() => {
        isSendingRef.current = false;
      });
  }, [
    abort,
    attachments,
    chatId,
    editingId,
    hasModel,
    hasPreparingAttachment,
    hasText,
    haptics,
    isSendEnabled,
    isStopMode,
    isWebSearchOn,
    onClearAttachments,
    onEditSend,
    sendMessage,
    setText,
    text,
    toast,
  ]);
  // A queued send belongs to the chat it was made in.
  useEffect(() => setIsSendQueued(false), [chatId]);
  // It also waits out a reply or a rewrite that started meanwhile: sending into a running reply would stop it.
  useEffect(() => {
    if (!isSendQueued || hasPreparingAttachment || isStopMode || isRewritePending) return;
    setIsSendQueued(false);
    send();
  }, [send, hasPreparingAttachment, isSendQueued, isStopMode, isRewritePending]);
  // Esc or ⌘. on a hardware keyboard closes what is open over the chat first, then stops the running reply, as the stop
  // button does. Under Settings, Esc closes Settings.
  const isOnScreen = useIsFocused();
  useEffect(
    () =>
      onKeyCommand((command) => {
        if (command === "stopReply" && isOnScreen && !dismissNewest() && isStopMode) abort();
      }),
    [abort, isOnScreen, isStopMode],
  );
  const submit = useCallback((): void => {
    if (!isStopMode) send();
  }, [send, isStopMode]);
  // The failed-send toast's Try Again sends what the field holds now, through the same path as Return.
  const submitRef = useRef<() => void>(submit);
  submitRef.current = submit;
  const registerSender = useComposerRestoreStore((st) => st.registerSender);
  useEffect(() => registerSender({ chatId, send: () => submitRef.current() }), [chatId, registerSender]);
  return { isStopMode, isSendEnabled, isOverTotal, send, submit };
}
