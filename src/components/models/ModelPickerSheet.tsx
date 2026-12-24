// The model sheet's container: `useModelPicker` reads the cloud list, the models on this device, the downloads and
// the chat's model; this hands its plain data to `ModelPickerView`. Auto-dismisses on a pick.

import React from "react";
import { ModelPickerView } from "@/components/models/ModelPickerView";
import type { ChatId } from "@/lib/types/ids";
import { useUpdateActiveChatModel } from "@/modules/chat/hooks/useUpdateActiveChatModel";
import { useModelPicker } from "@/modules/models/hooks/useModelPicker";

export interface ModelPickerSheetProps {
  isOpen: boolean;
  onClose: () => void;
  // The open chat, pinned to in "current" mode. Null while one is being created: the picker lives in the header, which
  // outlives the screen, and with no chat to pin to a pick can only move the global default.
  chatId: ChatId | null;
}

export function ModelPickerSheet({ isOpen, onClose, chatId }: ModelPickerSheetProps): React.ReactElement {
  const onUseReadyModel = useUpdateActiveChatModel();
  const picker = useModelPicker({ chatId, isOpen, onClose, onUseReadyModel });
  return <ModelPickerView isOpen={isOpen} onClose={onClose} {...picker} />;
}
