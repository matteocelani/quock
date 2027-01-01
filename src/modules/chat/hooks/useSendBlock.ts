import React from "react";
import { isMac } from "@/lib/device/idiom";
import { type CloudBlock, useCloudBlock } from "@/lib/ollama/cloudAccess";
import { isLocalModelName, isOllamaLocalModelName } from "@/lib/ollama/modelNames";
import { useIsOllamaBackend } from "@/lib/ollama/resolveClient";
import { useOllamaConnection } from "@/lib/ollama/useOllamaConnection";
import type { ChatId } from "@/lib/types/ids";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import { useCloudHold } from "@/modules/auth/hooks/useCloudHold";
import { type CloudHold, ollamaHold } from "@/modules/auth/lib/cloudHold";
import { useAvailableModels } from "@/modules/models/hooks/useAvailableModels";
import { useChatModel } from "@/modules/models/hooks/useChatModel";
import { useHasToolsCapability } from "@/modules/models/hooks/useModelCapabilities";
import { useListInstalledOnDeviceModels } from "@/modules/models/hooks/useOnDeviceModels";

// `checking`: still looking, or Ollama was just asked to open; nothing is wrong yet.
export type SendBlockReason = CloudHold | "modelMissing" | "noModel";

export interface SendBlock {
  reason: SendBlockReason;
  // The model the notice names, when there is one.
  modelName: string | null;
}

// Why this chat cannot send on the Mac right now, or null. Always null off the Mac, where the composer decides as before.
export function useSendBlock(chatId: ChatId): SendBlock | null {
  const { model, pinnedName, removedName } = useChatModel(chatId);
  const { status } = useOllamaConnection();
  const hold = useCloudHold();
  // A list on its way may still name a model: only once none is can nobody answer.
  const { isLoading: isListingAny } = useAvailableModels();
  const { isLoading: isListingInstalled } = useListInstalledOnDeviceModels();
  const isLooking = isListingAny || isListingInstalled || status === "checking" || status === "looking";
  const modelName = pinnedName ?? model?.name ?? null;
  return React.useMemo(() => {
    const blocked = (reason: SendBlockReason): SendBlock => ({ reason, modelName });
    if (!isMac()) return null;
    if (modelName === null) return blocked(isLooking ? "checking" : "noModel");
    if (!isLocalModelName(modelName)) return hold === null ? null : blocked(hold);
    if (!isOllamaLocalModelName(modelName)) return null;
    const held = ollamaHold(status);
    if (held !== null) return blocked(held);
    return removedName !== null ? blocked("modelMissing") : null;
  }, [hold, isLooking, modelName, removedName, status]);
}

// Why Search is not available to this model on the Mac, or null. A model on this Mac searches with the account that
// answers cloud models, so it is closed by the same things.
export function useWebSearchBlock(modelName: string | undefined): CloudBlock | null {
  const cloudBlock = useCloudBlock();
  const isOllamaBackend = useIsOllamaBackend();
  const { isAuthenticated } = useAuth();
  if (!isMac() || modelName === undefined) return null;
  return cloudBlock ?? (!isOllamaBackend && !isAuthenticated ? "signedOut" : null);
}

// Whether a turn may offer the web to this model. Where Search reads as off because it is closed, none is offered.
export function useCanSearchWeb(modelName: string | undefined): boolean {
  const hasTools = useHasToolsCapability(modelName);
  return useWebSearchBlock(modelName) === null && hasTools;
}
