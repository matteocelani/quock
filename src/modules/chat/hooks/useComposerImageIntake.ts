// Images that reach the composer without the + panel: pasted into the field or dropped on the card. Each lands in the
// attachment draft like a picked photo (preparing, then ready), and the card shows the drop outline while one is dragged over it.

import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import {
  onDropHover,
  onDropImage,
  onPasteImage,
  setDropRegion,
  setPasteActive,
  type IntakeImage,
} from "@/lib/composerIntake/composerIntake";
import { useToast } from "@/lib/hooks/useToast";
import { attachLimitToast } from "@/lib/hooks/toastCatalog";
import { buildAttachment } from "@/modules/chat/lib/attachmentDraft";
import { ATTACHMENT_SELECTION_LIMIT } from "@/modules/chat/constants";
import type { UiAttachment } from "@/modules/chat/types";

export interface UseComposerImageIntakeInput {
  onAttach: (file: UiAttachment) => void;
  currentCount: number;
}

export interface UseComposerImageIntakeResult {
  isDropTarget: boolean;
  // Attach to the composer card's view so the drop region tracks it.
  measureCard: (card: View | null) => void;
  // The field's focus decides whether a pasted image goes here or to the system.
  setFieldFocused: (isFocused: boolean) => void;
}

export function useComposerImageIntake({ onAttach, currentCount }: UseComposerImageIntakeInput): UseComposerImageIntakeResult {
  const toast = useToast();
  const [isDropTarget, setIsDropTarget] = useState<boolean>(false);
  const accept = useCallback(
    (image: IntakeImage): void => {
      if (currentCount >= ATTACHMENT_SELECTION_LIMIT) {
        toast(attachLimitToast("images", ATTACHMENT_SELECTION_LIMIT));
        return;
      }
      onAttach(
        buildAttachment(
          { filename: image.fileName, uri: image.uri, mimeType: image.mimeType, originalWidth: image.width, originalHeight: image.height },
          image.sizeBytes,
        ),
      );
    },
    [currentCount, onAttach, toast],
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
  const measureCard = useCallback((card: View | null): void => {
    card?.measureInWindow((x, y, width, height) => setDropRegion({ x, y, width, height }));
  }, []);
  return { isDropTarget, measureCard, setFieldFocused: setPasteActive };
}
