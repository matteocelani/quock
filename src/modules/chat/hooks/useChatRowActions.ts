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

export interface ChatRowMenuState<Anchor> {
  // Null while closed.
  target: { chat: ChatSummary; anchor: Anchor } | null;
  open: (chat: ChatSummary, anchor: Anchor) => void;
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
  menu?: { chat: ChatSummary; anchor: Anchor };
  renaming?: Pick<ChatSummary, "id" | "title">;
}

export function useChatRowActions<Anchor>(
  { onPin, onDelete, onRename, onShare }: ChatRowHandlers,
  initial?: ChatRowActionsInitial<Anchor>,
): ChatRowActions<Anchor> {
  const [target, setTarget] = useState<{ chat: ChatSummary; anchor: Anchor } | null>(initial?.menu ?? null);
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
  const pendingRenameRef = useRef<ChatSummary | null>(null);
  const onClosed = useCallback((): void => {
    const chat = pendingRenameRef.current;
    pendingRenameRef.current = null;
    if (chat !== null) startRename(chat);
  }, [startRename]);
  const menu = useMemo<ChatRowMenuState<Anchor>>(() => {
    const act = (run: (chat: ChatSummary) => void): (() => void) => (): void => {
      if (target === null) return;
      setTarget(null);
      run(target.chat);
    };
    return {
      target,
      open: (chat, anchor): void => {
        pendingRenameRef.current = null;
        setTarget({ chat, anchor });
      },
      close,
      onClosed,
      pin: act((chat) => onPin(chat.id, !chat.isPinned)),
      rename: act((chat) => {
        pendingRenameRef.current = chat;
      }),
      share: act((chat) => onShare(chat.id)),
      delete: act((chat) => deleteChat(chat.id)),
    };
  }, [close, deleteChat, onClosed, onPin, onShare, target]);
  return useMemo<ChatRowActions<Anchor>>(
    () => ({ menu, rename, onSwipeOpen, delete: deleteChat }),
    [deleteChat, menu, onSwipeOpen, rename],
  );
}
