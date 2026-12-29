// The composer's attachment draft. A photo lands as `preparing`: its resize and byte read run right after the pick behind
// a ring, and tapping the ring (or removing the tile) cancels the work by id.

import { useCallback, useEffect, useRef, useState } from "react";
import { useToast } from "@/lib/hooks/useToast";
import { photoPrepareFailedToast } from "@/lib/hooks/toastCatalog";
import { materializeImageAttachment } from "@/modules/chat/lib/imageUpload";
import { discardPicked, holdFiles, keepFilesWhile, releaseFiles } from "@/modules/chat/lib/attachmentFiles";
import { settlePrepared } from "@/modules/chat/lib/attachmentDraft";
import { ATTACHMENT_SELECTION_LIMIT } from "@/modules/chat/constants";
import type { UiAttachment } from "@/modules/chat/types";

export interface AttachmentDraft {
  attachments: UiAttachment[];
  add: (file: UiAttachment) => void;
  // By stable id, not index: idempotent against a double-fired tap and immune to a stale index after a re-render.
  remove: (id: string) => void;
  clear: () => void;
}

export function useAttachmentDraft(): AttachmentDraft {
  const toast = useToast();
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
  useEffect(() => {
    const heldIds = heldIdsRef.current;
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      heldIds.forEach(releaseFiles);
    };
  }, []);
  const prepare = useCallback(
    async (file: UiAttachment): Promise<void> => {
      try {
        const prepared = await materializeImageAttachment({ ...file, status: "ready" });
        if (!isMountedRef.current || cancelledRef.current.has(file.id)) return;
        const settled = settlePrepared(prepared);
        hold(settled);
        setAttachments((prev) => prev.map((a) => (a.id === file.id ? settled : a)));
        if (settled.uri !== file.uri) discardPicked(file.uri);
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
    (file: UiAttachment): void => {
      // Last-line guard: never exceed the cap even if a picker over-delivers or a sheet gate is bypassed.
      setAttachments((prev) => (prev.length >= ATTACHMENT_SELECTION_LIMIT ? prev : [...prev, file]));
      hold(file);
      if (file.status === "preparing") void keepFilesWhile(prepare(file));
    },
    [hold, prepare],
  );
  const remove = useCallback((id: string): void => {
    cancelledRef.current.add(id);
    release(id);
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  }, [release]);
  const clear = useCallback((): void => {
    heldIdsRef.current.forEach(release);
    setAttachments([]);
  }, [release]);
  return { attachments, add, remove, clear };
}
