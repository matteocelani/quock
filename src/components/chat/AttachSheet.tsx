// The panel that opens above the composer: Camera, Photos and Files, and the Thinking switch for models that reason.

import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import React, { useCallback } from "react";
import { Text, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import Brain from "lucide-react-native/icons/brain";
import Camera from "lucide-react-native/icons/camera";
import Folder from "lucide-react-native/icons/folder";
import ImageIcon from "lucide-react-native/icons/image";
import Info from "lucide-react-native/icons/info";
import type {
  UiAttachment,
  UiAttachmentInvalidReason,
} from "@/modules/chat/types";
import { isImageMime, isTextDocument } from "@/modules/chat/lib/documentText";
import { isPdf } from "@/modules/chat/lib/pdfDocument";
import { readUriAsBytes } from "@/modules/chat/lib/imageUpload";
import { baseAnimationDurationMs } from "@/lib/design/motion";
import { useToast } from "@/lib/hooks/useToast";
import { componentLayout, iconSize, strokeWidth } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { GlassOrb } from "@/components/ui/GlassOrb";
import { AttachTile, ThinkingRow } from "@/components/chat/AttachSheetRows";
import { useChatModel } from "@/modules/models/hooks/useChatModel";
import { useHasThinkingCapability } from "@/modules/models/hooks/useModelCapabilities";
import { useChatComposerModes } from "@/modules/chat/hooks/useChatComposerModes";
import type { ChatId } from "@/lib/types/ids";
import {
  ATTACHMENT_MAX_BYTES,
  ATTACHMENT_SELECTION_LIMIT,
} from "@/modules/chat/constants";

export interface AttachPanelProps {
  visible: boolean;
  onClose: () => void;
  onAttach: (file: UiAttachment) => void;
  // Attachments already on the composer draft — handlers cap new picks against this so the running total never exceeds ATTACHMENT_SELECTION_LIMIT (selectionLimit only bounds a single pick session).
  currentCount: number;
  chatId: ChatId;
}
function deriveFilename(uri: string, fallback: string): string {
  const trimmed = uri.split("?")[0] ?? uri;
  const last = trimmed.split("/").pop();
  return last && last.length > 0 ? last : fallback;
}
// Runs at pick time so the chip carries the verdict and Composer can disable Send without a wire round-trip.
function validateAttachment(
  sizeBytes: number,
  mimeType: string | undefined,
  filename: string,
): UiAttachmentInvalidReason | null {
  if (sizeBytes > ATTACHMENT_MAX_BYTES) return "too_large";
  // Images ride the vision path; text/code docs are inlined on send; a PDF does both (text layer for every model,
  // rendered pages for vision ones). Everything else (docx/binary) is unsupported.
  if (
    isImageMime(mimeType) ||
    isTextDocument(mimeType, filename) ||
    isPdf(mimeType, filename)
  )
    return null;
  return "unsupported_type";
}
// Monotonic per-session counter for unique attachment ids — survives duplicate-file picks (same uri).
let attachmentSeq = 0;
// Lifts validateAttachment into the chip shape the UI consumes. `data` is OPTIONAL: optimistic images omit it and
// carry original dimensions for the deferred send-time downscale; text docs pass their bytes in at attach.
function buildAttachment(
  base: {
    filename: string;
    uri: string;
    data?: Uint8Array;
    mimeType?: string;
    originalWidth?: number;
    originalHeight?: number;
  },
  sizeBytes: number,
): UiAttachment {
  const invalidReason = validateAttachment(
    sizeBytes,
    base.mimeType,
    base.filename,
  );
  const payload: UiAttachment = {
    id: `att-${(attachmentSeq += 1)}`,
    filename: base.filename,
    uri: base.uri,
    sizeBytes,
    status: invalidReason !== null ? "invalid" : "ready",
  };
  if (base.data !== undefined) payload.data = base.data;
  if (base.mimeType !== undefined) payload.mimeType = base.mimeType;
  if (base.originalWidth !== undefined)
    payload.originalWidth = base.originalWidth;
  if (base.originalHeight !== undefined)
    payload.originalHeight = base.originalHeight;
  if (invalidReason !== null) payload.invalidReason = invalidReason;
  return payload;
}

export function AttachPanel({
  visible,
  onClose,
  onAttach,
  currentCount,
  chatId,
}: AttachPanelProps): React.ReactElement | null {
  const toast = useToast();
  const colors = useThemeColors();
  const { model } = useChatModel(chatId);
  const hasThinking = useHasThinkingCapability(model?.name);
  const { thinkEnabled, setThinkEnabled } = useChatComposerModes(chatId);
  const isFull = currentCount >= ATTACHMENT_SELECTION_LIMIT;
  const panel = componentLayout.attachPanel;
  // The panel closes first so the picker opens over a clean composer; a cancelled pick just leaves it closed.
  const handleCamera = useCallback(async (): Promise<void> => {
    if (currentCount >= ATTACHMENT_SELECTION_LIMIT) {
      toast({
        title: `You can attach up to ${ATTACHMENT_SELECTION_LIMIT} images`,
        tone: "error",
      });
      return;
    }
    onClose();
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        console.warn("AttachSheet: camera permission denied");
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        quality: 0.85,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset) return;
      // Optimistic attach: record the ORIGINAL captured uri + dimensions so the chip paints immediately; the
      // downscale + byte read defer to send so they never block a mid-attach remove. sizeBytes is the estimate (or 0).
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
        tone: "error",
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
      // Optimistic attach: one chip per picked photo with its ORIGINAL uri + dimensions; defer the downscale +
      // byte read to send so a mid-attach remove still paints. sizeBytes is the picker's fileSize estimate (or 0).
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
        tone: "error",
      });
      return;
    }
    onClose();
    try {
      // Accept any type; the chip itself flags unsupported mimes and Composer disables Send. Several at once, because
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
      const capNote = ` ${overCap} more didn't fit — a message carries up to ${ATTACHMENT_SELECTION_LIMIT}.`;
      if (unread > 0) {
        toast({
          title: `${unread} file${unread > 1 ? "s" : ""} couldn't be read`,
          description: `${
            attached > 0 ? `${attached} attached.` : "Nothing was attached."
          }${overCap > 0 ? capNote : ""}`,
          tone: "error",
        });
      } else if (overCap > 0) {
        toast({
          title: `Only ${remaining} more file${remaining > 1 ? "s" : ""} fit`,
          description: `A message carries up to ${ATTACHMENT_SELECTION_LIMIT} attachments.`,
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
    <Animated.View
      entering={FadeIn.duration(baseAnimationDurationMs)}
      exiting={FadeOut.duration(baseAnimationDurationMs)}
      className="self-center"
      style={{ width: "100%", maxWidth: componentLayout.attachStrip.maxWidth, paddingHorizontal: componentLayout.composerCard.sidePad, marginBottom: panel.gap }}
    >
      <GlassOrb variant="regular" borderRadius={panel.radius}>
        <View style={{ padding: panel.pad, gap: panel.gap }}>
          {isFull ? (
            <View className="flex-row items-center" style={{ gap: 6, paddingHorizontal: 6, paddingTop: 2 }}>
              <Info size={iconSize.sm} color={colors.labelSecondary} strokeWidth={strokeWidth.bold} />
              <Text className="font-sans text-footnote text-label-secondary">
                A message carries up to {ATTACHMENT_SELECTION_LIMIT} attachments.
              </Text>
            </View>
          ) : null}
          <View className="flex-row" style={{ gap: panel.gap, opacity: isFull ? 0.45 : 1 }}>
            <AttachTile icon={Camera} label="Camera" isDisabled={isFull} onPress={(): void => run(handleCamera, "camera")} />
            <AttachTile icon={ImageIcon} label="Photos" isDisabled={isFull} onPress={(): void => run(handlePhoto, "photo")} />
            <AttachTile icon={Folder} label="Files" isDisabled={isFull} onPress={(): void => run(handleFile, "file")} />
          </View>
          <View className="bg-fill-tertiary overflow-hidden" style={{ borderRadius: panel.cardRadius }}>
            <ThinkingRow
              icon={Brain}
              isOn={hasThinking && thinkEnabled}
              isDisabled={!hasThinking}
              subtitle={hasThinking ? "Reason step by step before replying" : `Not available with ${model?.name ?? "this model"}`}
              onToggle={(next: boolean): void => setThinkEnabled(next)}
            />
          </View>
        </View>
      </GlassOrb>
    </Animated.View>
  );
}
