// The composer's attachment draft. A photo lands as `preparing`: its resize and byte read run right after the pick behind
// a ring, and tapping the ring (or removing the tile) cancels the work by id.

import { useCallback, useEffect, useRef, useState } from "react";
import { useToast } from "@/lib/hooks/useToast";
import { photoPrepareFailedToast } from "@/lib/hooks/toastCatalog";
import { materializeImageAttachment } from "@/modules/chat/lib/imageUpload";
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
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);
  const prepare = useCallback(
    async (file: UiAttachment): Promise<void> => {
      try {
        const prepared = await materializeImageAttachment({ ...file, status: "ready" });
        if (!isMountedRef.current || cancelledRef.current.has(file.id)) return;
        const settled = settlePrepared(prepared);
        setAttachments((prev) => prev.map((a) => (a.id === file.id ? settled : a)));
      } catch (err) {
        console.warn("useAttachmentDraft: a photo could not be prepared", err);
        if (!isMountedRef.current || cancelledRef.current.has(file.id)) return;
        setAttachments((prev) => prev.filter((a) => a.id !== file.id));
        toast(photoPrepareFailedToast(file.filename));
      }
    },
    [toast],
  );
  const add = useCallback(
    (file: UiAttachment): void => {
      // Last-line guard: never exceed the cap even if a picker over-delivers or a sheet gate is bypassed.
      setAttachments((prev) => (prev.length >= ATTACHMENT_SELECTION_LIMIT ? prev : [...prev, file]));
      if (file.status === "preparing") void prepare(file);
    },
    [prepare],
  );
  const remove = useCallback((id: string): void => {
    cancelledRef.current.add(id);
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  }, []);
  const clear = useCallback((): void => setAttachments([]), []);
  return { attachments, add, remove, clear };
}
