// The panel that opens above the composer: Camera, Photos and Files, and the Thinking switch (dimmed, with its reason,
// for a model that cannot reason).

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
import { discardPicked, keepFilesWhile } from "@/modules/chat/lib/attachmentFiles";
import { useAttachFiles } from "@/modules/chat/hooks/useAttachFiles";
import { useToast } from "@/lib/hooks/useToast";
import { attachLimitToast } from "@/lib/hooks/toastCatalog";
import { cameraDeniedToast, cameraFailedToast, photosFailedToast } from "@/lib/hooks/systemToasts";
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
  onAttach: (file: UiAttachment) => boolean;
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
  const { thinkEnabled, setThinkEnabled } = useChatComposerModes(chatId, model?.name);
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
      const isAttached = onAttach(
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
      if (isAttached) return;
      discardPicked(asset.uri);
      toast(attachLimitToast("images", ATTACHMENT_SELECTION_LIMIT));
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
      let hasRefused = false;
      for (const asset of result.assets) {
        const isAttached = onAttach(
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
        if (isAttached) continue;
        hasRefused = true;
        discardPicked(asset.uri);
      }
      if (hasRefused) toast(attachLimitToast("images", ATTACHMENT_SELECTION_LIMIT));
    } catch (err) {
      console.warn("AttachSheet: photo library failed", err);
      toast(photosFailedToast((): void => void handlePhotoRef.current()));
    }
  }, [currentCount, onAttach, onClose, toast]);
  const handlePhotoRef = useRef(handlePhoto);
  handlePhotoRef.current = handlePhoto;
  const { pickFiles } = useAttachFiles({ onAttach, currentCount, onPicking: onClose });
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
      onFiles={(): void => run(pickFiles, "file")}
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
