// Images that reach the composer without the + panel: pasted into the field or dropped on the card; on the Mac, files too. Each lands in the
// attachment draft like a picked photo (preparing, then ready), and the card shows the drop outline while one is dragged over it.

import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import {
  onDropFiles,
  onDropHover,
  onDropImage,
  onPasteImage,
  setDropRegion,
  setPasteActive,
  type IntakeImage,
} from "@/modules/chat/lib/composerIntake";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import { useToast } from "@/lib/hooks/useToast";
import { attachLimitToast } from "@/lib/hooks/toastCatalog";
import { useAttachFiles } from "@/modules/chat/hooks/useAttachFiles";
import { discardPicked, keepFilesWhile } from "@/modules/chat/lib/attachmentFiles";
import { buildAttachment } from "@/modules/chat/lib/attachmentDraft";
import { ATTACHMENT_SELECTION_LIMIT } from "@/modules/chat/constants";
import type { UiAttachment } from "@/modules/chat/types";

const WHOLE_WINDOW = { x: 0, y: 0, width: Number.MAX_SAFE_INTEGER, height: Number.MAX_SAFE_INTEGER } as const;
const NOWHERE = { x: 0, y: 0, width: 0, height: 0 } as const;

export interface UseComposerImageIntakeInput {
  onAttach: (file: UiAttachment) => boolean;
  currentCount: number;
}

export interface UseComposerImageIntakeResult {
  isDropTarget: boolean;
  // Attach to the composer card's view so the drop region tracks it.
  measureCard: (card: View | null) => void;
  // The field's focus decides whether a pasted image comes here or is dropped.
  setFieldFocused: (isFocused: boolean) => void;
}

export function useComposerImageIntake({ onAttach, currentCount }: UseComposerImageIntakeInput): UseComposerImageIntakeResult {
  const toast = useToast();
  const [isDropTarget, setIsDropTarget] = useState<boolean>(false);
  const accept = useCallback(
    (image: IntakeImage): void => {
      const isAttached = onAttach(
        buildAttachment(
          { filename: image.fileName, uri: image.uri, mimeType: image.mimeType, originalWidth: image.width, originalHeight: image.height },
          image.sizeBytes,
        ),
      );
      if (isAttached) return;
      discardPicked(image.uri);
      toast(attachLimitToast("images", ATTACHMENT_SELECTION_LIMIT));
    },
    [onAttach, toast],
  );
  const { attachFiles } = useAttachFiles({ onAttach, currentCount });
  useEffect(
    () =>
      onDropFiles((files) => {
        setIsDropTarget(false);
        keepFilesWhile(attachFiles(files)).catch((err: unknown) => {
          console.warn("useComposerImageIntake: dropped files failed", err);
        });
      }),
    [attachFiles],
  );
  useEffect(() => {
    const offPaste = onPasteImage(accept);
    const offDrop = onDropImage((image) => {
      setIsDropTarget(false);
      accept(image);
    });
    const offHover = onDropHover(setIsDropTarget);
    return () => {
      offPaste();
      offDrop();
      offHover();
    };
  }, [accept]);
  // The region outlives the composer, and a file dropped where no chat is up would be copied for nobody.
  useEffect(
    () => (): void => {
      if (IS_MAC_BUILD) setDropRegion(NOWHERE);
    },
    [],
  );
  const measureCard = useCallback((card: View | null): void => {
    // A Mac takes files anywhere over the chat; a finger has to bring its picture to the card.
    if (IS_MAC_BUILD) {
      if (card !== null) setDropRegion(WHOLE_WINDOW);
      return;
    }
    card?.measureInWindow((x, y, width, height) => setDropRegion({ x, y, width, height }));
  }, []);
  return { isDropTarget, measureCard, setFieldFocused: setPasteActive };
}
