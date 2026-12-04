// The panel that opens above the composer: Camera, Photos and Files, and the Thinking switch for models that reason.

import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import React, { useCallback } from "react";
import { ScrollView, Text, View, useWindowDimensions } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import Brain from "lucide-react-native/icons/brain";
import Camera from "lucide-react-native/icons/camera";
import Folder from "lucide-react-native/icons/folder";
import ImageIcon from "lucide-react-native/icons/image";
import Info from "lucide-react-native/icons/info";
import type { UiAttachment } from "@/modules/chat/types";
import { buildAttachment, deriveFilename } from "@/modules/chat/lib/attachmentDraft";
import { readUriAsBytes } from "@/modules/chat/lib/imageUpload";
import { baseAnimationDurationMs } from "@/lib/design/motion";
import { useToast } from "@/lib/hooks/useToast";
import { cameraDeniedToast } from "@/lib/hooks/toastCatalog";
import { componentLayout, strokeWidth } from "@/lib/design/tokens";
import { useIsLargeText } from "@/lib/hooks/useIsLargeText";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { GlassOrb } from "@/components/ui/GlassOrb";
import { AttachTile, ThinkingRow } from "@/components/chat/AttachSheetRows";
import { useChatModel } from "@/modules/models/hooks/useChatModel";
import { useHasThinkingCapability } from "@/modules/models/hooks/useModelCapabilities";
import { useChatComposerModes } from "@/modules/chat/hooks/useChatComposerModes";
import type { ChatId } from "@/lib/types/ids";
import { ATTACHMENT_SELECTION_LIMIT } from "@/modules/chat/constants";

export interface AttachPanelProps {
  visible: boolean;
  onClose: () => void;
  onAttach: (file: UiAttachment) => void;
  // Attachments already on the composer draft — handlers cap new picks against this so the running total never exceeds ATTACHMENT_SELECTION_LIMIT (selectionLimit only bounds a single pick session).
  currentCount: number;
  chatId: ChatId;
}

export function AttachPanel({
  visible,
  onClose,
  onAttach,
  currentCount,
  chatId,
}: AttachPanelProps): React.ReactElement | null {
  const toast = useToast();
  const { model } = useChatModel(chatId);
  const hasThinking = useHasThinkingCapability(model?.name);
  const { thinkEnabled, setThinkEnabled } = useChatComposerModes(chatId);
  const isFull = currentCount >= ATTACHMENT_SELECTION_LIMIT;
  // The panel closes first so the picker opens over a clean composer; a cancelled pick just leaves it closed.
  const handleCamera = useCallback(async (): Promise<void> => {
    if (currentCount >= ATTACHMENT_SELECTION_LIMIT) {
      toast({
        title: `You can attach up to ${ATTACHMENT_SELECTION_LIMIT} images`,
        description: "Remove one to add another.",
        tone: "info",
      });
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
      console.error("AttachSheet: camera failed", err);
    }
  }, [currentCount, onAttach, onClose, toast]);
  const handlePhoto = useCallback(async (): Promise<void> => {
    // Cap the picker to slots left on the running total — selectionLimit only bounds one pick session, so reopening the sheet would otherwise stack past the cap.
    const remaining = ATTACHMENT_SELECTION_LIMIT - currentCount;
    if (remaining <= 0) {
      toast({
        title: `You can attach up to ${ATTACHMENT_SELECTION_LIMIT} images`,
        description: "Remove one to add another.",
        tone: "info",
      });
      return;
    }
    onClose();
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        console.warn("AttachSheet: photo library permission denied");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        // Pick several photos in one trip instead of reopening the sheet per image; the OS picker handles the multi-select + confirm UI.
        allowsMultipleSelection: true,
        // Remaining slots only — never 0 (guarded above); expo-image-picker treats selectionLimit 0 as UNLIMITED.
        selectionLimit: remaining,
        quality: 0.85,
        // iPhone photos are HEIC; the Ollama Cloud gateway sniffs the bytes and rejects HEIC as
        // "application/octet-stream". 'compatible' makes iOS transcode to JPEG so the gateway accepts it.
        preferredAssetRepresentationMode:
          ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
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
      console.error("AttachSheet: photo library failed", err);
    }
  }, [currentCount, onAttach, onClose, toast]);
  const handleFile = useCallback(async (): Promise<void> => {
    // Same running-total guard the photo picker uses: the OS limit only bounds one trip, so reopening the sheet would
    // otherwise stack past the cap.
    const remaining = ATTACHMENT_SELECTION_LIMIT - currentCount;
    if (remaining <= 0) {
      toast({
        title: `You can attach up to ${ATTACHMENT_SELECTION_LIMIT} files`,
        description: "Remove one to add another.",
        tone: "info",
      });
      return;
    }
    onClose();
    try {
      // Accept any type; the tile itself flags unsupported mimes and Composer disables Send. Several at once, because
      // a question is often about two documents — a bill and the one before it, a contract and its annex.
      const result = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
        multiple: true,
      });
      if (result.canceled) return;
      // The OS picker has no per-trip limit for documents, so the slots left are enforced here.
      const attempted = Math.min(result.assets.length, remaining);
      let unread = 0;
      for (const asset of result.assets.slice(0, attempted)) {
        // Per file, not per trip: one unreadable pick used to abort the loop and drop every file chosen after it.
        try {
          const bytes = await readUriAsBytes(asset.uri);
          onAttach(
            buildAttachment(
              {
                filename: asset.name,
                uri: asset.uri,
                data: bytes,
                ...(asset.mimeType !== undefined
                  ? { mimeType: asset.mimeType }
                  : {}),
              },
              bytes.byteLength,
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
        toast({
          title: `Only ${attached} of ${result.assets.length} files attached`,
          description:
            overCap > 0
              ? `A message carries up to ${ATTACHMENT_SELECTION_LIMIT} attachments.`
              : "Some files couldn't be read.",
          tone: "warning",
        });
      }
    } catch (err) {
      console.warn("AttachSheet: document picker failed", err);
    }
  }, [currentCount, onAttach, onClose, toast]);
  if (!visible) return null;
  const run = (handler: () => Promise<void>, name: string): void => {
    handler().catch((err: unknown) => {
      console.error(`AttachPanel: ${name} handler crashed`, err);
    });
  };
  return (
    <AttachPanelView
      isFull={isFull}
      hasThinking={hasThinking}
      isThinkingOn={hasThinking && thinkEnabled}
      thinkingSubtitle={hasThinking ? "Reason step by step before replying" : `Not available with ${model?.name ?? "this model"}`}
      onCamera={(): void => run(handleCamera, "camera")}
      onPhotos={(): void => run(handlePhoto, "photo")}
      onFiles={(): void => run(handleFile, "file")}
      onToggleThinking={setThinkEnabled}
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
}

// The panel itself: glass, the composer's width, the sources over the Thinking card. Web search is not here, its pill in the composer is the toggle.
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
}: AttachPanelViewProps): React.ReactElement {
  const colors = useThemeColors();
  const panel = componentLayout.attachPanel;
  const isLarge = useIsLargeText();
  const { height: windowHeight } = useWindowDimensions();
  // The composer's column: the panel is always as wide as the card under it.
  const card = componentLayout.composerCard;
  return (
    <Animated.View
      entering={FadeIn.duration(baseAnimationDurationMs)}
      exiting={FadeOut.duration(baseAnimationDurationMs)}
      className="self-center"
      style={{ width: "100%", maxWidth: card.maxWidth + card.sidePad * 2, paddingHorizontal: card.sidePad, marginBottom: panel.gap }}
    >
      <GlassOrb variant="regular" borderRadius={panel.radius}>
        {/* At accessibility sizes the panel may outgrow the room above the composer: it scrolls instead of running under the header. */}
        <ScrollView scrollEnabled={isLarge} bounces={false} style={{ maxHeight: isLarge ? windowHeight * panel.maxHeightRatioLarge : undefined }} contentContainerStyle={{ padding: panel.pad, gap: panel.gap }}>
          {isFull ? (
            <View className="flex-row items-center" style={{ gap: panel.notice.gap, paddingHorizontal: panel.notice.padX, paddingTop: panel.notice.padTop }}>
              <Info size={panel.notice.glyph} color={colors.labelSecondary} strokeWidth={strokeWidth.bold} />
              <Text className="flex-1 font-sans text-footnote text-label-secondary">
                A message carries up to {ATTACHMENT_SELECTION_LIMIT} attachments.
              </Text>
            </View>
          ) : null}
          <View className="flex-row" style={{ gap: panel.gap }}>
            <AttachTile icon={Camera} label="Camera" isDisabled={isFull} onPress={onCamera} />
            <AttachTile icon={ImageIcon} label="Photos" isDisabled={isFull} onPress={onPhotos} />
            <AttachTile icon={Folder} label="Files" isDisabled={isFull} onPress={onFiles} />
          </View>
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
    </Animated.View>
  );
}
