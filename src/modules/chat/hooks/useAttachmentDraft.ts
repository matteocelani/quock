// The composer's attachment draft. A photo lands as `preparing`: its resize and byte read run right after the pick behind
// a ring, and tapping the ring (or removing the tile) cancels the work by id.

import { useCallback, useEffect, useRef, useState } from "react";
import { useDb } from "@/lib/contexts/DbContext";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import { useToast } from "@/lib/hooks/useToast";
import { photoPrepareFailedToast } from "@/lib/hooks/toastCatalog";
import { materializeImageAttachment } from "@/modules/chat/lib/imageUpload";
import { discardPicked, discardUnsent, holdFiles, keepFilesWhile, releaseFiles } from "@/modules/chat/lib/attachmentFiles";
import { settlePrepared } from "@/modules/chat/lib/attachmentDraft";
import { ATTACHMENT_SELECTION_LIMIT } from "@/modules/chat/constants";
import type { UiAttachment } from "@/modules/chat/types";

export interface AttachmentDraft {
  attachments: UiAttachment[];
  // False when the draft is already full, so that whoever brings a file can say so. One that comes back, from a failed
  // send or an edit left, always finds its place.
  add: (file: UiAttachment, isReturning?: boolean) => boolean;
  // By stable id, not index: idempotent against a double-fired tap and immune to a stale index after a re-render.
  remove: (id: string) => void;
  clear: () => void;
}

export function useAttachmentDraft(limit: number = ATTACHMENT_SELECTION_LIMIT): AttachmentDraft {
  const toast = useToast();
  const { attachments: files } = useDb();
  const [attachments, setAttachments] = useState<UiAttachment[]>([]);
  // Ids dropped while their photo was still being prepared: the finished work is discarded, never resurrected.
  const cancelledRef = useRef<Set<string>>(new Set());
  const isMountedRef = useRef<boolean>(true);
  // The tiles whose files are held against a sweep, from the pick until the tile is sent, removed or left behind.
  const heldIdsRef = useRef<Set<string>>(new Set());
  const hold = useCallback((file: UiAttachment): void => {
    heldIdsRef.current.add(file.id);
    holdFiles(file.id, [file.uri]);
  }, []);
  const release = useCallback((id: string): void => {
    heldIdsRef.current.delete(id);
    releaseFiles(id);
  }, []);
  const shownRef = useRef<readonly UiAttachment[]>(attachments);
  const filesRef = useRef(files);
  filesRef.current = files;
  useEffect(() => {
    const heldIds = heldIdsRef.current;
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      heldIds.forEach(releaseFiles);
      // A chat left on the Mac keeps its draft, which holds these. After Delete All Data nothing does.
      if (IS_MAC_BUILD) void discardUnsent(filesRef.current, shownRef.current.map(({ uri }) => uri));
    };
  }, []);
  const prepare = useCallback(
    async (file: UiAttachment): Promise<void> => {
      try {
        const prepared = await materializeImageAttachment({ ...file, status: "ready" });
        if (!isMountedRef.current || cancelledRef.current.has(file.id)) {
          if (prepared.uri !== file.uri) discardPicked(prepared.uri);
          return;
        }
        const settled = settlePrepared(prepared);
        hold(settled);
        setAttachments((prev) => prev.map((a) => (a.id === file.id ? settled : a)));
      } catch (err) {
        console.warn("useAttachmentDraft: a photo could not be prepared", err);
        if (!isMountedRef.current || cancelledRef.current.has(file.id)) return;
        // The tile stays, as a bad one: a send may be waiting for it, and would go out without the photo.
        const unreadable: UiAttachment = { ...file, status: "invalid", invalidReason: "unsupported_type" };
        setAttachments((prev) => prev.map((a) => (a.id === file.id ? unreadable : a)));
        toast(photoPrepareFailedToast(file.filename));
      }
    },
    [hold, toast],
  );
  const add = useCallback(
    (file: UiAttachment, isReturning = false): boolean => {
      // Counted here and not from a render: two drops in a row are both read before the first one shows.
      if (!isReturning && heldIdsRef.current.size >= limit) return false;
      cancelledRef.current.delete(file.id);
      hold(file);
      setAttachments((prev) => [...prev, file]);
      if (file.status === "preparing") void keepFilesWhile(prepare(file));
      return true;
    },
    [hold, limit, prepare],
  );
  const remove = useCallback((id: string): void => {
    cancelledRef.current.add(id);
    release(id);
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  }, [release]);
  // After the render that drops a tile or swaps its photo for the resized copy, once the Mac's kept draft has let go of
  // the file too.
  useEffect(() => {
    const removed = shownRef.current.filter((a) => cancelledRef.current.has(a.id) && !attachments.includes(a));
    const uriNow = new Map(attachments.map(({ id, uri }) => [id, uri]));
    const resized = shownRef.current.filter(({ id, uri }) => uriNow.has(id) && uriNow.get(id) !== uri);
    shownRef.current = attachments;
    resized.forEach(({ uri }) => discardPicked(uri));
    if (removed.length > 0) void discardUnsent(files, removed.map(({ uri }) => uri));
  }, [attachments, files]);
  const clear = useCallback((): void => {
    heldIdsRef.current.forEach(release);
    setAttachments([]);
  }, [release]);
  return { attachments, add, remove, clear };
}
