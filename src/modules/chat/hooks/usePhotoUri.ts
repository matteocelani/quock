// A sent photo's drawable uri for its bubble, and the same looked up again on a tap, for the viewer and its Share.

import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { useDb } from "@/lib/contexts/DbContext";
import type { DbAttachment } from "@/lib/db/types";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { findPhotoUri, restorePhoto } from "@/modules/chat/lib/photoFile";

export interface UsePhotoUriResult {
  // Undefined for anything but a photo.
  uri: string | undefined;
  withUri: (onUri: (uri: string) => void) => void;
}

export function usePhotoUri(attachment: DbAttachment): UsePhotoUriResult {
  const { attachments } = useDb();
  const isPhoto = attachment.mimeType?.startsWith("image/") === true;
  const found = useMemo(() => (isPhoto ? findPhotoUri(attachment) : undefined), [attachment, isPhoto]);
  const { data: restored } = useQuery<string, Error>({
    queryKey: queryKeys.photoFile(attachment.id),
    queryFn: () => restorePhoto(attachment, attachments),
    enabled: isPhoto && found === undefined,
    staleTime: Infinity,
    // Kept only while drawn: the file may be gone again by the next time.
    gcTime: 0,
  });
  const withUri = useCallback(
    (onUri: (uri: string) => void): void => {
      // A photo with no file is its bytes, already encoded above; a file may have gone since.
      const now = attachment.uri === null ? found : findPhotoUri(attachment);
      if (now !== undefined) {
        onUri(now);
        return;
      }
      restorePhoto(attachment, attachments)
        .then(onUri)
        .catch((err: unknown) => console.warn("usePhotoUri: could not restore the photo", err));
    },
    [attachment, attachments, found],
  );
  // The lost path keeps the photo's tile in place until the restored file lands in it.
  return { uri: isPhoto ? (found ?? restored ?? attachment.uri ?? undefined) : undefined, withUri };
}
