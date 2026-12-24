// The usage-limit card's way on: move this chat to a model on the phone. One installed model is a choice already made;
// with several, or none yet, it returns "choose" and the screen opens the picker on its on-device tab.

import React from "react";
import { useAvailableModels } from "@/modules/models/hooks/useAvailableModels";
import { useChatModel } from "@/modules/models/hooks/useChatModel";
import type { ChatId } from "@/lib/types/ids";

export type SwitchToOnDeviceResult = "switched" | "choose";

export function useSwitchToOnDevice(chatId: ChatId): () => SwitchToOnDeviceResult {
  const { data: models } = useAvailableModels();
  const { setForCurrentChat } = useChatModel(chatId);
  return React.useCallback((): SwitchToOnDeviceResult => {
    const local = (models ?? []).filter((model) => model.isOnDevice === true);
    const only = local.length === 1 ? local[0] : undefined;
    if (only === undefined) return "choose";
    setForCurrentChat(only);
    return "switched";
  }, [models, setForCurrentChat]);
}
