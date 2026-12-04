// The usage-limit card's way on: move this chat to a model on the phone. One installed model is a choice already made;
// with several, or none yet, the picker opens on its on-device tab.

import React from "react";
import { useAvailableModels } from "@/modules/models/hooks/useAvailableModels";
import { useChatModel } from "@/modules/models/hooks/useChatModel";
import { useUIStore } from "@/lib/stores/ui.store";
import type { ChatId } from "@/lib/types/ids";

export function useSwitchToOnDevice(chatId: ChatId): () => void {
  const { data: models } = useAvailableModels();
  const { setForCurrentChat } = useChatModel(chatId);
  const openLocalModelPicker = useUIStore((s) => s.openLocalModelPicker);
  return React.useCallback((): void => {
    const local = (models ?? []).filter((model) => model.isOnDevice === true);
    const only = local.length === 1 ? local[0] : undefined;
    if (only !== undefined) {
      setForCurrentChat(only);
      return;
    }
    openLocalModelPicker();
  }, [models, openLocalModelPicker, setForCurrentChat]);
}
