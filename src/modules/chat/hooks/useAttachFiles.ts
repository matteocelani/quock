// Files on their way into the attachment draft: chosen in the system's file picker, or handed over by a drop or a paste.

import * as DocumentPicker from "expo-document-picker";
import { useCallback, useMemo, useRef } from "react";
import { isMac } from "@/lib/device/idiom";
import { filesFailedToast } from "@/lib/hooks/systemToasts";
import { attachLimitToast, partialAttachToast } from "@/lib/hooks/toastCatalog";
import { useToast } from "@/lib/hooks/useToast";
import { ATTACHMENT_SELECTION_LIMIT, FOLDER_MIME } from "@/modules/chat/constants";
import { buildAttachment } from "@/modules/chat/lib/attachmentDraft";
import { discardPicked, discardPickerInbox } from "@/modules/chat/lib/attachmentFiles";
import { isImageMime, isTextData, isTextDocument } from "@/modules/chat/lib/documentText";
import { readUriAsBytes } from "@/modules/chat/lib/imageUpload";
import { isPdf } from "@/modules/chat/lib/pdfDocument";
import type { UiAttachment } from "@/modules/chat/types";

export interface IncomingFile {
  uri: string;
  name: string;
  size?: number | undefined;
  mimeType?: string | undefined;
}

const PLAIN_TEXT = "text/plain";
const SVG = "image/svg+xml";

// On a Mac people hand over code and notes of every kind. An SVG is text that no model takes as a picture.
function macMimeType({ name, mimeType }: IncomingFile, bytes: Uint8Array | undefined): string | undefined {
  if (mimeType === SVG) return PLAIN_TEXT;
  if (bytes === undefined || isTextDocument(mimeType, name) || isPdf(mimeType, name)) return mimeType;
  return isTextData(bytes) ? PLAIN_TEXT : mimeType;
}

export interface UseAttachFilesArgs {
  // False when the draft had no place left for it.
  onAttach: (file: UiAttachment) => boolean;
  // Already on the draft, so the running total never passes the cap.
  currentCount: number;
  // The pick is going ahead: a panel in the way closes.
  onPicking?: () => void;
}

export interface AttachFiles {
  pickFiles: () => Promise<void>;
  attachFiles: (files: readonly IncomingFile[]) => Promise<void>;
}

export function useAttachFiles({ onAttach, currentCount, onPicking }: UseAttachFilesArgs): AttachFiles {
  const toast = useToast();
  const attachFiles = useCallback(
    async (files: readonly IncomingFile[]): Promise<void> => {
      const remaining = ATTACHMENT_SELECTION_LIMIT - currentCount;
      if (remaining <= 0) {
        files.forEach(({ uri }) => discardPicked(uri));
        toast(attachLimitToast("files", ATTACHMENT_SELECTION_LIMIT));
        return;
      }
      // The OS picker has no per-trip limit for documents, so the slots left are enforced here.
      const attempted = Math.min(files.length, remaining);
      let unread = 0;
      let refused = 0;
      for (const asset of files.slice(0, attempted)) {
        // Per file, not per trip: one unreadable pick used to abort the loop and drop every file chosen after it.
        try {
          // An image goes the way of a picked photo: attached unread, then resized and re-encoded behind its ring.
          const isPhoto = isImageMime(asset.mimeType) && !(isMac() && asset.mimeType === SVG);
          const bytes = isPhoto || asset.mimeType === FOLDER_MIME ? undefined : await readUriAsBytes(asset.uri);
          const mimeType = isMac() ? macMimeType(asset, bytes) : asset.mimeType;
          const isAttached = onAttach(
            buildAttachment(
              {
                filename: asset.name,
                uri: asset.uri,
                ...(bytes !== undefined ? { data: bytes } : {}),
                ...(mimeType !== undefined ? { mimeType } : {}),
              },
              bytes?.byteLength ?? asset.size ?? 0,
            ),
          );
          if (!isAttached) {
            refused += 1;
            discardPicked(asset.uri);
          }
        } catch (err) {
          console.warn("useAttachFiles: could not read a file", err);
          unread += 1;
          discardPicked(asset.uri);
        }
      }
      files.slice(attempted).forEach(({ uri }) => discardPicked(uri));
      // One toast, because the store keeps only the last; counted, since a pick can lose files two ways at once:
      // unreadable, and past the slots left.
      const attached = attempted - unread - refused;
      const overCap = files.length - attempted + refused;
      if (attached === 0 && unread === 0) {
        toast(attachLimitToast("files", ATTACHMENT_SELECTION_LIMIT));
        return;
      }
      if (unread > 0 || overCap > 0) {
        toast(partialAttachToast(attached, files.length, overCap > 0, ATTACHMENT_SELECTION_LIMIT));
      }
    },
    [currentCount, onAttach, toast],
  );
  const pickFiles = useCallback(async (): Promise<void> => {
    if (currentCount >= ATTACHMENT_SELECTION_LIMIT) {
      toast(attachLimitToast("files", ATTACHMENT_SELECTION_LIMIT));
      return;
    }
    onPicking?.();
    try {
      // Accept any type; the tile itself flags unsupported mimes and Composer disables Send. Several at once, because
      // a question is often about two documents — a bill and the one before it, a contract and its annex.
      const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: true }).finally(discardPickerInbox);
      if (!result.canceled) await attachFiles(result.assets);
    } catch (err) {
      console.warn("useAttachFiles: document picker failed", err);
      toast(filesFailedToast((): void => void pickFilesRef.current()));
    }
  }, [attachFiles, currentCount, onPicking, toast]);
  // Try Again on a toast reruns the latest handler, which the toast outlives.
  const pickFilesRef = useRef(pickFiles);
  pickFilesRef.current = pickFiles;
  return useMemo(() => ({ pickFiles, attachFiles }), [attachFiles, pickFiles]);
}
