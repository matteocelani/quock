// The panel that opens above the composer: Camera, Photos and Files, and the Thinking switch (dimmed, with its reason,
// for a model that cannot reason).

import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import React, { useCallback, useRef } from "react";
import { ScrollView, View } from "react-native";
import Brain from "lucide-react-native/icons/brain";
import Camera from "lucide-react-native/icons/camera";
import Folder from "lucide-react-native/icons/folder";
import ImageIcon from "lucide-react-native/icons/image";
import Info from "lucide-react-native/icons/info";
import type { UiAttachment } from "@/modules/chat/types";
import { buildAttachment, deriveFilename } from "@/modules/chat/lib/attachmentDraft";
import { discardPickerInbox, keepFilesWhile } from "@/modules/chat/lib/attachmentFiles";
import { isImageMime } from "@/modules/chat/lib/documentText";
import { readUriAsBytes } from "@/modules/chat/lib/imageUpload";
import { useToast } from "@/lib/hooks/useToast";
import { attachLimitToast, partialAttachToast } from "@/lib/hooks/toastCatalog";
import { cameraDeniedToast, cameraFailedToast, filesFailedToast, photosFailedToast } from "@/lib/hooks/systemToasts";
import { componentLayout } from "@/lib/design/tokens";
import { useDevice } from "@/lib/device/DeviceProvider";
import { useTextScale } from "@/lib/device/textScale";
import { GlassOrb } from "@/components/ui/GlassOrb";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Text } from "@/components/ui/Text";
import { AttachTile, ThinkingRow } from "@/components/chat/AttachSheetRows";
import { useChatModel } from "@/modules/models/hooks/useChatModel";
import { useHasThinkingCapability } from "@/modules/models/hooks/useModelCapabilities";
import { formatModelName } from "@/modules/models/lib/formatModelName";
import { useChatComposerModes } from "@/modules/chat/hooks/useChatComposerModes";
import type { ChatId } from "@/lib/types/ids";
import { ATTACHMENT_SELECTION_LIMIT } from "@/modules/chat/constants";

export interface AttachPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onAttach: (file: UiAttachment) => void;
  // Attachments already on the composer draft — handlers cap new picks against this so the running total never exceeds ATTACHMENT_SELECTION_LIMIT (selectionLimit only bounds a single pick session).
  currentCount: number;
  chatId: ChatId;
  // The most height the composer leaves it under the header; past it the panel scrolls.
  room?: number;
  // Over an inert composer: the glass dims what it holds rather than sitting under a faded parent.
  isDisabled?: boolean;
}

export function AttachPanel({
  isOpen,
  onClose,
  onAttach,
  currentCount,
  chatId,
  room,
  isDisabled = false,
}: AttachPanelProps): React.ReactElement | null {
  const toast = useToast();
  const { model } = useChatModel(chatId);
  const hasThinking = useHasThinkingCapability(model?.name);
  const { thinkEnabled, setThinkEnabled } = useChatComposerModes(chatId);
  const isFull = currentCount >= ATTACHMENT_SELECTION_LIMIT;
  // The panel closes first so the picker opens over a clean composer; a cancelled pick just leaves it closed.
  const handleCamera = useCallback(async (): Promise<void> => {
    if (currentCount >= ATTACHMENT_SELECTION_LIMIT) {
      toast(attachLimitToast("images", ATTACHMENT_SELECTION_LIMIT));
      return;
    }
    onClose();
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        console.warn("AttachSheet: camera permission denied");
        toast(cameraDeniedToast());
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        quality: 0.85,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset) return;
      // The tile paints at once as `preparing`; the downscale and byte read run behind its ring and can be cancelled.
      onAttach(
        buildAttachment(
          {
            filename: asset.fileName ?? deriveFilename(asset.uri, "camera.jpg"),
            uri: asset.uri,
            originalWidth: asset.width,
            originalHeight: asset.height,
            ...(asset.mimeType !== undefined ? { mimeType: asset.mimeType } : {}),
          },
          asset.fileSize ?? 0,
        ),
      );
    } catch (err) {
      console.warn("AttachSheet: camera failed", err);
      toast(cameraFailedToast((): void => void keepFilesWhile(handleCameraRef.current())));
    }
  }, [currentCount, onAttach, onClose, toast]);
  // Try Again on a toast reruns the latest handler, which the toast outlives.
  const handleCameraRef = useRef(handleCamera);
  handleCameraRef.current = handleCamera;
  const handlePhoto = useCallback(async (): Promise<void> => {
    // Cap the picker to slots left on the running total — selectionLimit only bounds one pick session, so reopening the sheet would otherwise stack past the cap.
    const remaining = ATTACHMENT_SELECTION_LIMIT - currentCount;
    if (remaining <= 0) {
      toast(attachLimitToast("images", ATTACHMENT_SELECTION_LIMIT));
      return;
    }
    onClose();
    try {
      // The system photo picker runs outside Quock and needs no library permission, so none is asked for.
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        // Pick several photos in one trip instead of reopening the sheet per image; the OS picker handles the multi-select + confirm UI.
        allowsMultipleSelection: true,
        // Remaining slots only — never 0 (guarded above); expo-image-picker treats selectionLimit 0 as UNLIMITED.
        selectionLimit: remaining,
        // iPhone photos are HEIC; the Ollama Cloud gateway sniffs the bytes and rejects HEIC as
        // "application/octet-stream". 'compatible' makes iOS transcode to JPEG so the gateway accepts it.
        preferredAssetRepresentationMode:
          ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
        // No `quality`: below 1 the picker re-encodes every full-size photo first; the preparing tile already recompresses.
      });
      if (result.canceled) return;
      // One tile per picked photo, each preparing behind its own ring; sizeBytes is the picker's estimate until it lands.
      for (const asset of result.assets) {
        onAttach(
          buildAttachment(
            {
              filename: asset.fileName ?? deriveFilename(asset.uri, "photo.jpg"),
              uri: asset.uri,
              originalWidth: asset.width,
              originalHeight: asset.height,
              ...(asset.mimeType !== undefined
                ? { mimeType: asset.mimeType }
                : {}),
            },
            asset.fileSize ?? 0,
          ),
        );
      }
    } catch (err) {
      console.warn("AttachSheet: photo library failed", err);
      toast(photosFailedToast((): void => void handlePhotoRef.current()));
    }
  }, [currentCount, onAttach, onClose, toast]);
  const handlePhotoRef = useRef(handlePhoto);
  handlePhotoRef.current = handlePhoto;
  const handleFile = useCallback(async (): Promise<void> => {
    // Same running-total guard the photo picker uses: the OS limit only bounds one trip, so reopening the sheet would
    // otherwise stack past the cap.
    const remaining = ATTACHMENT_SELECTION_LIMIT - currentCount;
    if (remaining <= 0) {
      toast(attachLimitToast("files", ATTACHMENT_SELECTION_LIMIT));
      return;
    }
    onClose();
    try {
      // Accept any type; the tile itself flags unsupported mimes and Composer disables Send. Several at once, because
      // a question is often about two documents — a bill and the one before it, a contract and its annex.
      const result = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
        multiple: true,
      }).finally(discardPickerInbox);
      if (result.canceled) return;
      // The OS picker has no per-trip limit for documents, so the slots left are enforced here.
      const attempted = Math.min(result.assets.length, remaining);
      let unread = 0;
      for (const asset of result.assets.slice(0, attempted)) {
        // Per file, not per trip: one unreadable pick used to abort the loop and drop every file chosen after it.
        try {
          // An image goes the way of a picked photo: attached unread, then resized and re-encoded behind its ring.
          const bytes = isImageMime(asset.mimeType) ? undefined : await readUriAsBytes(asset.uri);
          onAttach(
            buildAttachment(
              {
                filename: asset.name,
                uri: asset.uri,
                ...(bytes !== undefined ? { data: bytes } : {}),
                ...(asset.mimeType !== undefined
                  ? { mimeType: asset.mimeType }
                  : {}),
              },
              bytes?.byteLength ?? asset.size ?? 0,
            ),
          );
        } catch (err) {
          console.warn("AttachSheet: could not read a picked file", err);
          unread += 1;
        }
      }
      // One toast, because the store keeps only the last: two calls here meant the dropped file was announced and then
      // instantly overwritten by the softer cap warning, which is the silence this branch exists to remove.
      // Counted, not assumed: a pick can lose files two ways at once — unreadable, and past the slots left — and the
      // description has to hold for both, since the store shows one toast and this is the only account of the pick.
      const attached = attempted - unread;
      const overCap = result.assets.length - attempted;
      if (unread > 0 || overCap > 0) {
        toast(partialAttachToast(attached, result.assets.length, overCap > 0, ATTACHMENT_SELECTION_LIMIT));
      }
    } catch (err) {
      console.warn("AttachSheet: document picker failed", err);
      toast(filesFailedToast((): void => void handleFileRef.current()));
    }
  }, [currentCount, onAttach, onClose, toast]);
  const handleFileRef = useRef(handleFile);
  handleFileRef.current = handleFile;
  if (!isOpen) return null;
  const run = (handler: () => Promise<void>, name: string): void => {
    keepFilesWhile(handler()).catch((err: unknown) => {
      console.warn(`AttachPanel: ${name} handler crashed`, err);
    });
  };
  return (
    <AttachPanelView
      isFull={isFull}
      hasThinking={hasThinking}
      isThinkingOn={hasThinking && thinkEnabled}
      thinkingSubtitle={hasThinking ? "Reason step by step before replying" : `Not available with ${model ? formatModelName(model.name) : "this model"}`}
      onCamera={(): void => run(handleCamera, "camera")}
      onPhotos={(): void => run(handlePhoto, "photo")}
      onFiles={(): void => run(handleFile, "file")}
      onToggleThinking={setThinkEnabled}
      room={room}
      isDisabled={isDisabled}
    />
  );
}

export interface AttachPanelViewProps {
  // Eight attachments is the most a message carries: the sources stay, dimmed, with the reason above them.
  isFull: boolean;
  hasThinking: boolean;
  isThinkingOn: boolean;
  thinkingSubtitle: string;
  onCamera: () => void;
  onPhotos: () => void;
  onFiles: () => void;
  onToggleThinking: (next: boolean) => void;
  room?: number;
  isDisabled?: boolean;
}

// The panel itself: glass, the sources over the Thinking card. Web search is not here, its pill in the composer is the toggle.
// The composer places it in its column and unfolds it out of +.
// design: 10-home.html#Home · attach panel
// design: 10-home.html#Home · attach limits
export function AttachPanelView({
  isFull,
  hasThinking,
  isThinkingOn,
  thinkingSubtitle,
  onCamera,
  onPhotos,
  onFiles,
  onToggleThinking,
  room = Number.POSITIVE_INFINITY,
  isDisabled = false,
}: AttachPanelViewProps): React.ReactElement {
  const panel = componentLayout.attachPanel;
  const { isLarge } = useTextScale();
  // Sized against the sheet region: on a tabletop the composer and this panel rest on the base.
  const roomHeight = useDevice().regions.sheet.height;
  const maxHeight = isLarge ? Math.min(room, roomHeight * panel.ax.maxHeightRatio) : room;
  return (
    <GlassOrb variant="regular" borderRadius={panel.radius} isDisabled={isDisabled}>
      {/* The panel may outgrow the room above the composer: it scrolls instead of running under the header. */}
      {/* The composer's keyboard may still be up: a tile or the toggle answers the first tap, not the keyboard. */}
      <ScrollView bounces={false} keyboardShouldPersistTaps="handled" style={{ maxHeight: Number.isFinite(maxHeight) ? maxHeight : undefined }} contentContainerStyle={{ padding: panel.pad, gap: panel.gap }}>
        {isFull ? (
          <HStack gap={panel.notice.gap} style={{ paddingHorizontal: panel.notice.padX, paddingTop: panel.notice.padTop }}>
            <Icon icon={Info} size={panel.notice.glyph} tone="muted" />
            <Text variant="footnote" tone="muted" className="flex-1">
              A message carries up to {ATTACHMENT_SELECTION_LIMIT} attachments.
            </Text>
          </HStack>
        ) : null}
        <HStack gap={panel.gap} align="stretch">
          <AttachTile icon={Camera} label="Camera" isDisabled={isFull} onPress={onCamera} />
          <AttachTile icon={ImageIcon} label="Photos" isDisabled={isFull} onPress={onPhotos} />
          <AttachTile icon={Folder} label="Files" isDisabled={isFull} onPress={onFiles} />
        </HStack>
        <View className="bg-fill-tertiary overflow-hidden" style={{ borderRadius: panel.cardRadius }}>
          <ThinkingRow
            icon={Brain}
            isOn={isThinkingOn}
            isDisabled={!hasThinking}
            subtitle={thinkingSubtitle}
            onToggle={onToggleThinking}
          />
        </View>
      </ScrollView>
    </GlassOrb>
  );
}
