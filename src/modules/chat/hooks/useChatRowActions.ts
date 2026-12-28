// What a chat row's long-press menu and swipe rails do, and the rename prompt they share with the header's More menu.
// Pure view state over the caller's actions: the row the menu is for, the chat being renamed, the one open swipe.

import { useCallback, useMemo, useRef, useState } from "react";
import type { ChatSummary } from "@/lib/db/types";
import type { ChatId } from "@/lib/types/ids";

export interface ChatRowHandlers {
  onPin: (id: ChatId, isPinned: boolean) => void;
  onDelete: (id: ChatId) => void;
  onRename: (id: ChatId, title: string) => void;
  onShare: (id: ChatId) => void;
  // The menu keeps only the row's id, so pin and rename read the chat as it is when picked, not as it was long-pressed.
  resolveChat: (id: ChatId) => Pick<ChatSummary, "id" | "title" | "isPinned"> | undefined;
}

// The swipeable a row hands over when its rail opens; only `close` is needed.
export interface OpenSwipe {
  close: () => void;
}

export interface ChatRenamePrompt {
  isOpen: boolean;
  value: string;
  setValue: (value: string) => void;
  isConfirmDisabled: boolean;
  start: (chat: Pick<ChatSummary, "id" | "title">) => void;
  confirm: () => void;
  cancel: () => void;
}

export interface ChatRowMenuTarget<Anchor> {
  chatId: ChatId;
  anchor: Anchor;
}

export interface ChatRowMenuState<Anchor> {
  // Null while closed.
  target: ChatRowMenuTarget<Anchor> | null;
  open: (chat: Pick<ChatSummary, "id">, anchor: Anchor) => void;
  close: () => void;
  // Once the menu's window has gone: a second window presented while it is still up never shows on iOS.
  onClosed: () => void;
  // Each closes the menu, then acts on its chat.
  pin: () => void;
  rename: () => void;
  share: () => void;
  delete: () => void;
}

export interface ChatRowActions<Anchor> {
  menu: ChatRowMenuState<Anchor>;
  rename: ChatRenamePrompt;
  // One rail open at a time, as in Mail: a rail that opens closes the one before it.
  onSwipeOpen: (swipe: OpenSwipe | null) => void;
  // A delete from a rail or the menu; it forgets the open rail so the next swipe of that row opens again.
  delete: (id: ChatId) => void;
}

export interface ChatRowActionsInitial<Anchor> {
  menu?: ChatRowMenuTarget<Anchor>;
  renaming?: Pick<ChatSummary, "id" | "title">;
}

export function useChatRowActions<Anchor>(
  { onPin, onDelete, onRename, onShare, resolveChat }: ChatRowHandlers,
  initial?: ChatRowActionsInitial<Anchor>,
): ChatRowActions<Anchor> {
  const [target, setTarget] = useState<ChatRowMenuTarget<Anchor> | null>(initial?.menu ?? null);
  const [renamingId, setRenamingId] = useState<ChatId | null>(initial?.renaming?.id ?? null);
  const [renameValue, setRenameValue] = useState<string>(initial?.renaming?.title ?? "");
  const openSwipeRef = useRef<OpenSwipe | null>(null);
  const onSwipeOpen = useCallback((swipe: OpenSwipe | null): void => {
    const previous = openSwipeRef.current;
    if (previous !== null && previous !== swipe) previous.close();
    openSwipeRef.current = swipe;
  }, []);
  // Otherwise the equality check above short-circuits the next swipe of the same row.
  const forgetSwipe = useCallback((): void => {
    openSwipeRef.current = null;
  }, []);
  const deleteChat = useCallback(
    (id: ChatId): void => {
      forgetSwipe();
      onDelete(id);
    },
    [forgetSwipe, onDelete],
  );
  const trimmedRename = renameValue.trim();
  const startRename = useCallback((chat: Pick<ChatSummary, "id" | "title">): void => {
    setRenamingId(chat.id);
    setRenameValue(chat.title);
  }, []);
  const confirmRename = useCallback((): void => {
    forgetSwipe();
    if (renamingId === null || trimmedRename.length === 0) return;
    setRenamingId(null);
    onRename(renamingId, trimmedRename);
  }, [forgetSwipe, onRename, renamingId, trimmedRename]);
  const cancelRename = useCallback((): void => {
    forgetSwipe();
    setRenamingId(null);
  }, [forgetSwipe]);
  const rename = useMemo<ChatRenamePrompt>(
    () => ({
      isOpen: renamingId !== null,
      value: renameValue,
      setValue: setRenameValue,
      isConfirmDisabled: trimmedRename.length === 0,
      start: startRename,
      confirm: confirmRename,
      cancel: cancelRename,
    }),
    [cancelRename, confirmRename, renameValue, renamingId, startRename, trimmedRename],
  );
  const close = useCallback((): void => setTarget(null), []);
  // Rename's alert is a window of its own, so it waits for the menu's to go.
  const pendingRenameRef = useRef<Pick<ChatSummary, "id" | "title"> | null>(null);
  const onClosed = useCallback((): void => {
    const chat = pendingRenameRef.current;
    pendingRenameRef.current = null;
    if (chat !== null) startRename(chat);
  }, [startRename]);
  // Apart from the menu, which changes with the list: every row holds this one, and a new one redraws them all.
  const open = useCallback((chat: Pick<ChatSummary, "id">, anchor: Anchor): void => {
    pendingRenameRef.current = null;
    setTarget({ chatId: chat.id, anchor });
  }, []);
  const menu = useMemo<ChatRowMenuState<Anchor>>(() => {
    const act = (run: (id: ChatId) => void): (() => void) => (): void => {
      if (target === null) return;
      setTarget(null);
      run(target.chatId);
    };
    return {
      target,
      open,
      close,
      onClosed,
      pin: act((id) => {
        const chat = resolveChat(id);
        if (chat !== undefined) onPin(id, !chat.isPinned);
      }),
      rename: act((id) => {
        pendingRenameRef.current = resolveChat(id) ?? null;
      }),
      share: act((id) => onShare(id)),
      delete: act((id) => deleteChat(id)),
    };
  }, [close, deleteChat, onClosed, onPin, onShare, open, resolveChat, target]);
  return useMemo<ChatRowActions<Anchor>>(
    () => ({ menu, rename, onSwipeOpen, delete: deleteChat }),
    [deleteChat, menu, onSwipeOpen, rename],
  );
}
