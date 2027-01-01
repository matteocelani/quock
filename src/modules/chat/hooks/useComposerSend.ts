// The composer's send button and Return key: send the draft, send an edit, or stop the running reply. Owns the
// double-send gate, the send queued behind a photo still being prepared, and the hardware keyboard's stop.

import { useIsFocused } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { onKeyCommand } from "@/modules/chat/lib/composerIntake";
import { attachLimitToast, sendFailedToast } from "@/lib/hooks/toastCatalog";
import { dismissNewest } from "@/lib/hooks/useDismissable";
import { useHaptics } from "@/lib/hooks/useHaptics";
import { useToast } from "@/lib/hooks/useToast";
import { useMacWindowStore } from "@/lib/stores/macWindow.store";
import type { ChatId, MessageId } from "@/lib/types/ids";
import { ATTACHMENT_SELECTION_LIMIT } from "@/modules/chat/constants";
import { useIsStreaming } from "@/modules/chat/hooks/useIsStreaming";
import { useSendMessage } from "@/modules/chat/hooks/useSendMessage";
import { keepFilesWhile } from "@/modules/chat/lib/attachmentFiles";
import { isTotalTooLarge } from "@/modules/chat/lib/attachmentDraft";
import { addedFiles, putBack } from "@/modules/chat/lib/trayFiles";
import { hasPendingRewrite, useHasPendingRewrite } from "@/modules/chat/stores/chatBusy.store";
import { useChatDraftsStore } from "@/modules/chat/stores/chatDrafts.store";
import { useComposerRestoreStore } from "@/modules/chat/stores/composerRestore.store";
import type { AddedFiles, UiAttachment } from "@/modules/chat/types";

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
  // What the edited message has already counts towards the total.
  keptBytes?: number;
  isWebSearchOn: boolean;
  onEditSend: (messageId: MessageId, content: string, added?: AddedFiles) => void;
  onClearAttachments: () => void;
  // See EditTray.take.
  onTakeAttachments: (ids: ReadonlySet<string>) => UiAttachment[];
  // Where the Mac keeps what the field holds, absent elsewhere.
  draftKey?: string | undefined;
}

export interface ComposerSend {
  // A running reply with nothing being edited: the button stops it.
  isStopMode: boolean;
  isSendEnabled: boolean;
  // The files together overflow the request, though each one fits.
  isOverTotal: boolean;
  // The send button: stops a running reply, otherwise sends.
  send: () => void;
  // Return: sends what the field holds, but never stops a reply.
  submit: (fieldText?: string) => void;
}

export function useComposerSend({
  chatId,
  text,
  setText,
  editingId,
  hasModel,
  attachments,
  keptBytes = 0,
  isWebSearchOn,
  onEditSend,
  onClearAttachments,
  onTakeAttachments,
  draftKey,
}: UseComposerSendArgs): ComposerSend {
  const haptics = useHaptics();
  const toast = useToast();
  const isStreaming = useIsStreaming(chatId);
  const { send: sendMessage, abort } = useSendMessage(chatId);
  const isEditing = editingId !== null;
  const hasText = text.trim().length > 0;
  const hasInvalidAttachment = useMemo<boolean>(() => attachments.some((a) => a.status === "invalid"), [attachments]);
  const hasPreparingAttachment = useMemo<boolean>(() => attachments.some((a) => a.status === "preparing"), [attachments]);
  const isOverTotal = useMemo<boolean>(() => isTotalTooLarge(attachments, keptBytes), [attachments, keptBytes]);
  const isStopMode = isStreaming && !isEditing;
  // The conversation's busy rule: a new turn would race the row a starting Continue resumes or a branch copies.
  const isRewritePending = useHasPendingRewrite(chatId);
  // A photo still being prepared doesn't hold send back: the send waits for it (see the queued send below).
  const canSend = hasModel && !hasInvalidAttachment && !isOverTotal;
  const isSendEnabled = hasText && canSend;
  // A queued send belongs to the message it was made for: another chat, or an edit begun or stopped, leaves it behind.
  const turnKey = editingId ?? chatId;
  const [queuedFor, setQueuedFor] = useState<ChatId | MessageId | null>(null);
  const isSendQueued = queuedFor === turnKey;
  // `isStreaming` flips only deep inside the async send, after the DB writes; a second tap in that window would append
  // a duplicate turn.
  const isSendingRef = useRef<boolean>(false);
  // A chat left while its turn is being stored: the question is sent, so it must not wait there as a draft.
  const leaveSendRef = useRef<(() => void) | null>(null);
  useEffect(() => () => leaveSendRef.current?.(), []);
  const sendDraft = useCallback((draft: string): void => {
    const content = draft.trim();
    if (isStopMode) {
      abort();
      return;
    }
    if (editingId !== null) {
      if (!canSend || content === "") return;
      haptics.light();
      if (hasPreparingAttachment) {
        setQueuedFor(turnKey);
        return;
      }
      // Editing ends once the edit is really sent: an older turn asks first, and Cancel keeps the edit in the field.
      if (attachments.length === 0) {
        onEditSend(editingId, content);
        return;
      }
      onEditSend(editingId, content, addedFiles(chatId, draftKey, attachments));
      return;
    }
    if (isSendingRef.current || !canSend || content === "" || hasPendingRewrite(chatId)) return;
    // Files an edit gave back can take the draft past what a message carries; none is dropped for it.
    if (attachments.length > ATTACHMENT_SELECTION_LIMIT) {
      toast(attachLimitToast("files", ATTACHMENT_SELECTION_LIMIT));
      return;
    }
    if (hasPreparingAttachment) {
      haptics.light();
      setQueuedFor(turnKey);
      return;
    }
    haptics.light();
    isSendingRef.current = true;
    let isPersisted = false;
    let isDraftForgotten = false;
    leaveSendRef.current = (): void => {
      if (draftKey === undefined) return;
      isDraftForgotten = true;
      useChatDraftsStore.getState().forget(draftKey);
    };
    // Thinking is decided in useSendMessage from the chat's own preference; web search is sticky across messages.
    // Leaving the chat drops the tiles, so their files are held until the rows name them, not for the whole reply.
    let endHold = (): void => undefined;
    const isStored = new Promise<void>((resolve) => {
      endHold = resolve;
    });
    const sending = sendMessage({
      text: content,
      attachments: attachments.filter((a) => a.status === "ready"),
      webSearch: isWebSearchOn,
      onPersisted: () => {
        isPersisted = true;
        leaveSendRef.current = null;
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
        if (!isPersisted && isDraftForgotten && draftKey !== undefined) putBack(chatId, draftKey, draft, attachments);
        if (!isPersisted) toast(sendFailedToast((): void => useComposerRestoreStore.getState().sendAgain(chatId, draftKey)));
      })
      .finally(() => {
        isSendingRef.current = false;
        leaveSendRef.current = null;
      });
  }, [
    abort,
    attachments,
    canSend,
    chatId,
    draftKey,
    editingId,
    hasPreparingAttachment,
    haptics,
    isStopMode,
    isWebSearchOn,
    onClearAttachments,
    onEditSend,
    sendMessage,
    setText,
    toast,
    turnKey,
  ]);
  const send = useCallback((): void => sendDraft(text), [sendDraft, text]);
  useEffect(() => setQueuedFor(null), [turnKey]);
  // It also waits out a reply or a rewrite that started meanwhile: sending into a running reply would stop it.
  useEffect(() => {
    if (!isSendQueued || hasPreparingAttachment || isStopMode || isRewritePending) return;
    setQueuedFor(null);
    send();
  }, [send, hasPreparingAttachment, isSendQueued, isStopMode, isRewritePending]);
  // Esc or ⌘. on a hardware keyboard closes what is open over the chat first, then stops the running reply, as the stop
  // button does. Under Settings, Esc closes Settings.
  const isOnScreen = useIsFocused();
  useEffect(
    () =>
      onKeyCommand((command) => {
        // Every window of the Mac sends its Esc here; off the Mac the one in front is always the main one.
        if (useMacWindowStore.getState().frontWindow !== "main") return;
        if (command === "stopReply" && isOnScreen && !dismissNewest() && isStopMode) abort();
      }),
    [abort, isOnScreen, isStopMode],
  );
  const submit = useCallback((fieldText: string = text): void => {
    if (!isStopMode) sendDraft(fieldText);
  }, [sendDraft, isStopMode, text]);
  // The failed-send toast's Try Again sends what the field holds now, through the same path as Return.
  const submitRef = useRef<() => void>(submit);
  submitRef.current = submit;
  const registerSender = useComposerRestoreStore((st) => st.registerSender);
  useEffect(
    () => registerSender({ chatId, draftKey, send: () => submitRef.current(), take: onTakeAttachments }),
    [chatId, draftKey, onTakeAttachments, registerSender],
  );
  return { isStopMode, isSendEnabled, isOverTotal, send, submit };
}
