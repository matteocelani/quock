// The chat's full-screen photo viewer, opened from a sent photo. A photo belongs to the chat it was opened in.

import React, { useEffect, useRef } from "react";
import { PhotoViewer } from "@/components/chat/PhotoViewer";
import type { ChatId } from "@/lib/types/ids";
import { photoStamp } from "@/modules/chat/lib/photoStamp";
import { usePhotoViewerStore } from "@/modules/chat/stores/photoViewer.store";

export function ChatPhotoViewer({ chatId }: { chatId: ChatId }): React.ReactElement {
  const viewedPhoto = usePhotoViewerStore((st) => st.photo);
  const closePhoto = usePhotoViewerStore((st) => st.close);
  useEffect(() => closePhoto, [chatId, closePhoto]);
  // The last photo stays drawn while the viewer fades out.
  const shownPhotoRef = useRef(viewedPhoto);
  if (viewedPhoto !== null) shownPhotoRef.current = viewedPhoto;
  const shownPhoto = shownPhotoRef.current;
  return (
    <PhotoViewer
      visible={viewedPhoto !== null}
      uri={shownPhoto?.uri ?? ""}
      filename={shownPhoto?.filename ?? ""}
      stamp={shownPhoto === null ? "" : photoStamp(shownPhoto.sentAt, new Date())}
      onClose={closePhoto}
    />
  );
}
