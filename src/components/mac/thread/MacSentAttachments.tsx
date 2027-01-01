// What was sent, over the message that sent it: pictures at their own shape, files as the composer's chips. A click on a
// picture opens it, a right click has the rest.

import { Image } from "expo-image";
import React, { useState } from "react";
import { View } from "react-native";
import FileText from "lucide-react-native/icons/file-text";
import { MacPressable } from "@/components/mac/MacPressable";
import { MacTag } from "@/components/mac/MacTag";
import { imageBox, type Size } from "@/components/mac/thread/imageBox";
import { copyPhoto, savePhoto, sharePhoto } from "@/components/mac/thread/photoActions";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Stack } from "@/components/ui/Stack";
import { Text } from "@/components/ui/Text";
import type { DbAttachment } from "@/lib/db/types";
import { macComposer } from "@/lib/design/tokens/components/mac";
import { macThread } from "@/lib/design/tokens/components/macThread";
import { photoCopyFailedToast, photoSaveFailedToast, photoShareFailedToast } from "@/lib/hooks/systemToasts";
import { useToast } from "@/lib/hooks/useToast";
import { MacControl } from "@/lib/mac/MacControl";
import type { ToastOptions } from "@/lib/stores/toast.store";
import { usePhotoUri } from "@/modules/chat/hooks/usePhotoUri";
import { fileLabel } from "@/modules/chat/lib/attachmentLabel";
import { pdfTrimOf } from "@/modules/chat/lib/pdfTrim";
import { findPhotoUri } from "@/modules/chat/lib/photoFile";

const ROW = macThread.attachments;
const CHIP = macComposer.chips;
const MENU = [
  { id: "open", title: "Quick Look" },
  { id: "copy", title: "Copy Image" },
  { id: "save", title: "Save Image As…" },
  { id: "share", title: "Share…" },
] as const;
// A row scrolled away and back takes its place at once, without waiting for the picture to say its size again.
const knownSizes = new Map<DbAttachment["id"], Size>();

export interface MacSentAttachmentsProps {
  attachments: readonly DbAttachment[];
  // The siblings are all the pictures of the message that can be drawn, the opened one among them.
  onOpen: (uri: string, filename: string, siblings: readonly { uri: string; filename: string }[]) => void;
}

interface SentImageProps {
  attachment: DbAttachment;
  onOpen: (uri: string, attachment: DbAttachment) => void;
}

function SentImage({ attachment, onOpen }: SentImageProps): React.ReactElement {
  const { id, filename } = attachment;
  const toast = useToast();
  const { uri, withUri } = usePhotoUri(attachment);
  const [size, setSize] = useState<Size | undefined>(() => knownSizes.get(id));
  const box = imageBox(size, ROW.imageSide);
  // Runs on the file as it is found at that moment, and offers the same once more when it fails.
  const attempt = (work: (uri: string) => Promise<unknown>, failed: (onTryAgain: () => void) => ToastOptions): void => {
    withUri((now) => {
      work(now).catch((err: unknown) => {
        console.warn("MacSentAttachments: a photo action failed", err);
        toast(failed(() => attempt(work, failed)));
      });
    });
  };
  const open = (): void => withUri((now) => onOpen(now, attachment));
  const run: Record<string, () => void> = {
    open,
    copy: () => attempt(copyPhoto, photoCopyFailedToast),
    save: () => attempt((now) => savePhoto(now, filename), photoSaveFailedToast),
    share: () => attempt((now) => sharePhoto(now, filename), photoShareFailedToast),
  };
  return (
    <MacControl contextMenu={MENU} onItemPress={(item): void => run[item]?.()}>
      <MacPressable onPress={open} accessibilityLabel={`Open ${filename}`} testID="sent-image">
        <View className="overflow-hidden bg-fill-secondary" style={{ ...box, borderRadius: ROW.imageRadius }}>
          {/* Never on disk: that copy would outlive the chat. */}
          <Image
            source={{ uri }}
            cachePolicy="memory"
            contentFit="cover"
            style={box}
            onLoad={({ source }): void => {
              const loaded = { width: source.width, height: source.height };
              knownSizes.set(id, loaded);
              setSize(loaded);
            }}
          />
        </View>
      </MacPressable>
    </MacControl>
  );
}

function SentFile({ attachment }: { attachment: DbAttachment }): React.ReactElement {
  const { title, meta } = fileLabel(attachment.filename, attachment.sizeBytes);
  const trim = pdfTrimOf(attachment.textContent);
  const detail = trim === null ? meta : `First ${trim.readPages} pages of ${trim.pageCount}`;
  return (
    <HStack
      className="max-w-full bg-fill-tertiary"
      style={{
        height: CHIP.height,
        paddingLeft: CHIP.padLeft,
        paddingRight: CHIP.padRight,
        gap: CHIP.gap,
        borderRadius: CHIP.radius,
      }}
    >
      <Icon icon={FileText} size={CHIP.glyph} tone="muted" />
      <Stack className="shrink">
        <Text variant="body" weight="medium" numberOfLines={1} ellipsizeMode="middle">
          {title}
        </Text>
        {detail !== "" ? (
          <Text variant="subhead" tone="muted" numberOfLines={1}>
            {detail}
          </Text>
        ) : null}
      </Stack>
      {attachment.isTextTrimmed ? <MacTag label="Trimmed" /> : null}
    </HStack>
  );
}

// design: 20-conversation.mac.html#Mac · Conversation · images
export function MacSentAttachments({ attachments, onOpen }: MacSentAttachmentsProps): React.ReactElement {
  const isImage = ({ mimeType }: DbAttachment): boolean => mimeType?.startsWith("image/") === true;
  const images = attachments.filter(isImage);
  const files = attachments.filter((attachment) => !isImage(attachment));
  const open = (uri: string, { id, filename }: DbAttachment): void => {
    const siblings = images.flatMap((image) => {
      const found = image.id === id ? uri : findPhotoUri(image);
      return found === undefined ? [] : [{ uri: found, filename: image.filename }];
    });
    onOpen(uri, filename, siblings);
  };
  return (
    <Stack className="px-4" align="end" style={{ gap: ROW.gap, paddingBottom: ROW.gap }}>
      {images.length > 0 ? (
        <HStack isWrapping align="end" justify="end" style={{ gap: ROW.imageGap }}>
          {images.map((attachment) => (
            <SentImage key={attachment.id} attachment={attachment} onOpen={open} />
          ))}
        </HStack>
      ) : null}
      {files.length > 0 ? (
        <HStack isWrapping justify="end" style={{ gap: ROW.gap }}>
          {files.map((attachment) => (
            <SentFile key={attachment.id} attachment={attachment} />
          ))}
        </HStack>
      ) : null}
    </Stack>
  );
}
