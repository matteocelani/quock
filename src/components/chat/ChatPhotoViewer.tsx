// The chat's full-screen photo viewer, opened from a sent photo. A photo belongs to the chat it was opened in.

import React, { useEffect } from "react";
import { PhotoViewer } from "@/components/chat/PhotoViewer";
import { useOverlayStore } from "@/lib/stores/overlay.store";
import type { ChatId } from "@/lib/types/ids";
import { photoStamp } from "@/modules/chat/lib/photoStamp";

export function ChatPhotoViewer({ chatId }: { chatId: ChatId }): React.ReactElement {
  const isOpen = useOverlayStore((s) => s.open?.kind === "photo");
  // The last photo stays drawn while the viewer fades out.
  const photo = useOverlayStore((s) => s.photo);
  const close = useOverlayStore((s) => s.close);
  useEffect(() => () => close("photo"), [chatId, close]);
  return (
    <PhotoViewer
      visible={isOpen}
      uri={photo?.uri ?? ""}
      filename={photo?.filename ?? ""}
      stamp={photo === null ? "" : photoStamp(photo.sentAt, new Date())}
      onClose={(): void => close("photo")}
    />
  );
}
